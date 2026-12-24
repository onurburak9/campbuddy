import logging
from datetime import datetime, timezone

from sqlalchemy.orm import joinedload

from db.models import Scan, ScanRun, ScanResult, ScanStatus
from db.session import get_db
from core.alerts import setup_problem
from core.availability import active_windows, check_availability
from core.booking import attempt_cart_add_batch, sidecar_healthy
from core.crypto import decrypt_password
from core.site_fit import SiteFit, fit_reasons, judge_site, sort_key
from core.events import (
    REASON_NO_CREDENTIALS,
    REASON_OVER_CAP,
    REASON_SIDECAR_UNAVAILABLE,
    RESULT_FAILURE,
    RESULT_SKIPPED,
    RESULT_SUCCESS,
    cart_add_event,
    classify_cart_error,
    login_detail_label,
)
from core.notifier import (
    notify_available,
    notify_cart_results,
    notify_scan_paused,
    notify_scan_stopped,
    NotificationPayload,
)

logger = logging.getLogger(__name__)

# The same setup error this many runs in a row pauses the scan (#152).
SETUP_ERROR_RUNS = 3


def _now():
    return datetime.now(timezone.utc)


def _as_date(value):
    return value.date() if hasattr(value, "date") else value


def _same_error_streak(db, scan_id: int, message: str) -> int:
    """How many of this scan's latest runs, newest first, failed with this message."""
    latest = (
        db.query(ScanRun.outcome, ScanRun.error_message)
        .filter(ScanRun.scan_id == scan_id)
        .order_by(ScanRun.started_at.desc(), ScanRun.id.desc())
        .limit(SETUP_ERROR_RUNS)
        .all()
    )
    streak = 0
    for outcome, error in latest:
        if outcome != "error" or error != message:
            break
        streak += 1
    return streak


def run_scan(scan_id: int, session_factory, settings) -> None:
    # TX1: load config, start run
    with get_db(session_factory) as db:
        scan = (
            db.query(Scan)
            .options(joinedload(Scan.user))
            .filter(Scan.id == scan_id, Scan.status == "active", Scan.deleted_at.is_(None))
            .first()
        )
        if not scan:
            logger.warning("Scan %d not found, inactive, or deleted", scan_id)
            return
        run = ScanRun(scan_id=scan_id, started_at=_now())
        db.add(run)
        db.flush()
        run_id = run.id

        if not active_windows(scan.search_windows):
            run.outcome = "no_results"
            run.sites_found = 0
            run.finished_at = _now()
            scan.status = ScanStatus.completed
            db.flush()
            db.expunge_all()
            notify_scan_stopped(scan, settings)
            return

        db.expunge_all()

    user = scan.user

    # Slow I/O: availability — no lock held
    try:
        sites = check_availability(scan)
    except Exception as e:
        logger.exception("Scan %d failed: %s", scan_id, e)
        with get_db(session_factory) as db:
            run = db.query(ScanRun).filter(ScanRun.id == run_id).first()
            run.outcome = "error"
            run.error_message = str(e)
            run.sites_found = 0
            run.finished_at = _now()
            reason = setup_problem(run.error_message)
            if reason and _same_error_streak(db, scan_id, run.error_message) >= SETUP_ERROR_RUNS:
                db.query(Scan).filter(Scan.id == scan_id).update({"status": ScanStatus.paused})
                logger.warning("Scan %d paused after %d runs failing with: %s", scan_id, SETUP_ERROR_RUNS, run.error_message)
            else:
                reason = None
        if reason:
            notify_scan_paused(scan, reason, settings)
        return

    current_keys = {(str(s.campsite_id), _as_date(s.booking_date)) for s in sites}

    # TX2: dedup + insert new results, collect payloads.
    # Under notify_on_new_only, an existing row is skipped only while it is
    # still available and its alert reached the user. A still-available row
    # whose alert never got through goes in retry_items: it is alerted again
    # but not carted again. A row that dropped out (is_available=False) and is
    # back counts as a fresh notification event: the same row is reactivated.
    new_items: list[tuple[int, NotificationPayload, dict]] = []
    retry_items: list[tuple[int, NotificationPayload]] = []
    # Rows already picked up this run. A key repeated within this run's sites
    # finds its row available and unnotified, and must not be retried as well.
    queued: set[int] = set()
    # How well each queued row fits the scan's site preferences (if any).
    fits: dict[int, SiteFit] = {}
    with get_db(session_factory) as db:
        for site in sites:
            booking_date = _as_date(site.booking_date)
            booking_end_date = _as_date(site.booking_end_date)
            campsite_id = str(site.campsite_id)
            seen = _now()
            result = None
            retry = False
            if scan.notify_on_new_only:
                existing = (
                    db.query(ScanResult)
                    .filter(
                        ScanResult.scan_id == scan_id,
                        ScanResult.campsite_id == campsite_id,
                        ScanResult.booking_date == booking_date,
                    )
                    .order_by(ScanResult.id.desc())
                    .first()
                )
                if existing and existing.is_available and (existing.notified or existing.id in queued):
                    logger.info(
                        "Scan %d: site %s on %s continuously available — skipping",
                        scan_id, campsite_id, booking_date,
                    )
                    continue
                if existing and existing.is_available:
                    logger.info(
                        "Scan %d: site %s on %s still available, alert never delivered — retrying",
                        scan_id, campsite_id, booking_date,
                    )
                    result = existing
                    retry = True
                elif existing:
                    logger.info(
                        "Scan %d: site %s on %s returned after absence — re-notifying",
                        scan_id, campsite_id, booking_date,
                    )
                    # Flip availability here, not only in the lifecycle pass, so
                    # a key repeated within this run's sites is skipped above.
                    # first_seen_at and scan_run_id are left as they were.
                    existing.is_available = True
                    existing.last_seen_at = seen
                    # Notification bookkeeping restarts; it is stamped below only
                    # if the send succeeds. Any earlier cart hold died when the
                    # site went unavailable, so its cart state is cleared too.
                    existing.notified = False
                    existing.notified_at = None
                    existing.cart_added = False
                    existing.cart_error = None
                    existing.cart_added_at = None
                    db.flush()
                    result = existing
                else:
                    logger.info(
                        "Scan %d: site %s on %s is new — notifying",
                        scan_id, campsite_id, booking_date,
                    )
            if result is None:
                result = ScanResult(
                    scan_run_id=run_id, scan_id=scan_id,
                    campsite_id=campsite_id,
                    facility_id=str(site.facility_id), facility_name=site.facility_name,
                    recreation_area_id=str(site.recreation_area_id), recreation_area=site.recreation_area,
                    site_name=site.campsite_site_name,
                    campsite_type=site.campsite_type,
                    booking_date=booking_date, booking_end_date=booking_end_date,
                    booking_url=site.booking_url, first_seen_at=seen, last_seen_at=seen,
                    is_available=True,
                )
                db.add(result)
                db.flush()
            queued.add(result.id)
            fit = judge_site(site, scan.site_preferences) if scan.site_preferences else None
            if fit is not None:
                fits[result.id] = fit
            payload = NotificationPayload(
                facility_name=site.facility_name, site_name=site.campsite_site_name,
                campsite_type=site.campsite_type, booking_date=booking_date,
                booking_end_date=booking_end_date, booking_url=site.booking_url,
                cart_added=False, nights=scan.nights,
                recreation_area=site.recreation_area,
                fit_reasons=fit_reasons(fit) if fit else [],
            )
            if retry:
                retry_items.append((result.id, payload))
                continue
            new_items.append((
                result.id, payload,
                {"booking_url": site.booking_url,
                 "check_in": booking_date.strftime("%m-%d-%Y"),
                 "check_out": booking_end_date.strftime("%m-%d-%Y")},
            ))

    # Best fit first: the alert lists these sites first, and when cart-add
    # is capped, the sites that fit best are the ones held. Sites that miss
    # a "must" are still alerted, just last. Ties keep camply's order.
    if fits:
        new_items.sort(key=lambda item: sort_key(fits[item[0]]))
        retry_items.sort(key=lambda item: sort_key(fits[item[0]]))

    # Availability lifecycle: bump last_seen for keys present this run,
    # flip previously-available keys that dropped out to unavailable.
    # Runs even when `sites` is empty (everything then goes unavailable).
    availability_now = _now()
    with get_db(session_factory) as db:
        rows = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).all()
        for r in rows:
            if (r.campsite_id, r.booking_date) in current_keys:
                r.last_seen_at = availability_now
                r.is_available = True
            elif r.is_available:
                r.is_available = False

    # Finalize the run NOW — before cart-add — so a sidecar crash can't orphan it.
    with get_db(session_factory) as db:
        run = db.query(ScanRun).filter(ScanRun.id == run_id).first()
        run.outcome = "success" if sites else "no_results"
        run.sites_found = len(sites)
        run.finished_at = _now()

    if not new_items and not retry_items:
        return

    # Email #1 — available (fast). Mark notified only if it reached the user.
    payloads = [p for _, p, _ in new_items]
    alert_ids = [rid for rid, _, _ in new_items] + [rid for rid, _ in retry_items]
    try:
        if notify_available(scan, payloads + [p for _, p in retry_items], settings):
            with get_db(session_factory) as db:
                db.query(ScanResult).filter(
                    ScanResult.id.in_(alert_ids)
                ).update({"notified": True, "notified_at": _now()}, synchronize_session=False)
        else:
            # The notifier logged each failed channel. Rows stay unnotified,
            # so the next run that still finds these sites sends them again.
            logger.info(
                "Available alert for scan %d reached no channel; %d sites will retry next run",
                scan_id, len(alert_ids),
            )
    except Exception as e:
        logger.error("Available notification failed for scan %d: %s", scan_id, e)

    # Retried rows were carted (or skipped) when they were new; only new ones go on.
    if not new_items:
        return

    # Cart-add + Email #2 — only when auto_book is on.
    if not scan.auto_book:
        return
    if not (user and user.recreationgov_email and user.recreationgov_password):
        # auto_book is on but the account has no Recreation.gov login stored.
        # Returning silently here is indistinguishable from "nothing was
        # available", so surface it as a skip.
        logger.info(cart_add_event(
            result=RESULT_SKIPPED, scan_id=scan_id,
            reason=REASON_NO_CREDENTIALS, found=len(new_items),
        ))
        return

    try:
        if not sidecar_healthy(settings):
            logger.warning("Sidecar unhealthy; skipping cart-add for scan %d", scan_id)
            logger.info(cart_add_event(
                result=RESULT_SKIPPED, scan_id=scan_id,
                reason=REASON_SIDECAR_UNAVAILABLE, found=len(new_items),
            ))
            notify_cart_results(scan, payloads, settings, sidecar_available=False)
            return

        pw = decrypt_password(user.recreationgov_password, settings.encryption_key)
        # Each add places a real 15-minute hold on a live campsite, and the
        # sidecar works through them one at a time — a popular campground can
        # free up dozens of sites at once, so only the first few are carted.
        cart_items = new_items[: settings.cart_add_max_sites]
        if len(new_items) > len(cart_items):
            logger.info(cart_add_event(
                result=RESULT_SKIPPED, scan_id=scan_id, reason=REASON_OVER_CAP,
                capped=len(cart_items), found=len(new_items),
            ))
        sites_payload = [s for _, _, s in cart_items]
        results = attempt_cart_add_batch(sites_payload, user.recreationgov_email, pw, settings)

        now = _now()
        with get_db(session_factory) as db:
            for (rid, payload, site), res in zip(cart_items, results):
                carted = bool(res.get("success"))
                error = None if carted else (res.get("error") or "")
                payload.cart_added = carted
                row = db.query(ScanResult).filter(ScanResult.id == rid).first()
                if row:
                    row.cart_added = carted
                    row.cart_error = error
                    if carted:
                        row.cart_added_at = now
                login_detail = None if carted else login_detail_label(res.get("login_detail"))
                logger.info(cart_add_event(
                    result=RESULT_SUCCESS if carted else RESULT_FAILURE,
                    scan_id=scan_id,
                    campsite_id=row.campsite_id if row else None,
                    reason=None if carted else classify_cart_error(error, login_detail),
                    duration_ms=res.get("duration_ms"),
                    login_detail=login_detail,
                    login_status=None if carted else res.get("login_status"),
                    error=error,
                ))
        notify_cart_results(scan, payloads, settings)
    except Exception as e:
        logger.error("Cart-add/notify phase failed for scan %d: %s", scan_id, e)
