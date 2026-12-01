"""What admins see across every scan: health, alerts sent, and auto-hold outcomes."""
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import case, func

from core.events import classify_cart_error
from core.services.history import next_check_at
from core.services.scans import get_scan
from db.models import Scan, ScanOutcome, ScanResult, ScanRun, ScanStatus

HEALTH_WINDOW = timedelta(hours=24)
# Failing: the last few checks all errored, or most checks in the window did.
FAILING_STREAK = 3
FAILING_MIN_CHECKS = 4
FAILING_OK_BELOW = 0.5

_OK = (ScanOutcome.success, ScanOutcome.no_results)


def _now() -> datetime:
    return datetime.now(timezone.utc)


@dataclass
class ScanHealth:
    last_run_at: Optional[datetime]
    next_run_at: Optional[datetime]
    checks_ok_24h: Optional[int]
    failing: bool


def is_failing(status: ScanStatus, last_outcomes: list, ok: int, total: int) -> bool:
    """`last_outcomes` are the newest finished checks, newest first."""
    if status != ScanStatus.active:
        return False
    if len(last_outcomes) >= FAILING_STREAK and all(
        o == ScanOutcome.error for o in last_outcomes[:FAILING_STREAK]
    ):
        return True
    return total >= FAILING_MIN_CHECKS and ok / total < FAILING_OK_BELOW


def scan_health(db, scans: list, now: Optional[datetime] = None) -> dict:
    """Health for many scans in two queries, keyed by scan id. Running checks don't count."""
    now = now or _now()
    ids = [s.id for s in scans]
    if not ids:
        return {}
    finished = ScanRun.outcome.isnot(None)

    window = (
        db.query(
            ScanRun.scan_id,
            func.count(ScanRun.id),
            func.sum(case((ScanRun.outcome.in_(_OK), 1), else_=0)),
        )
        .filter(ScanRun.scan_id.in_(ids), finished, ScanRun.started_at >= now - HEALTH_WINDOW)
        .group_by(ScanRun.scan_id)
        .all()
    )
    counts = {scan_id: (int(ok or 0), total) for scan_id, total, ok in window}

    rank = func.row_number().over(partition_by=ScanRun.scan_id, order_by=ScanRun.started_at.desc()).label("rank")
    ranked = (
        db.query(ScanRun.scan_id.label("scan_id"), ScanRun.outcome.label("outcome"), rank)
        .filter(ScanRun.scan_id.in_(ids), finished)
        .subquery()
    )
    recent: dict = {}
    for scan_id, outcome, _ in (
        db.query(ranked.c.scan_id, ranked.c.outcome, ranked.c.rank)
        .filter(ranked.c.rank <= FAILING_STREAK)
        .order_by(ranked.c.scan_id, ranked.c.rank)
        .all()
    ):
        recent.setdefault(scan_id, []).append(ScanOutcome(outcome) if isinstance(outcome, str) else outcome)

    health = {}
    for scan in scans:
        ok, total = counts.get(scan.id, (0, 0))
        last_run_at = scan.last_run_at
        if last_run_at is not None and last_run_at.tzinfo is None:
            last_run_at = last_run_at.replace(tzinfo=timezone.utc)
        health[scan.id] = ScanHealth(
            last_run_at=last_run_at,
            next_run_at=next_check_at(scan, last_run_at, now),
            checks_ok_24h=round(ok / total * 100) if total else None,
            failing=is_failing(scan.status, recent.get(scan.id, []), ok, total),
        )
    return health


def list_alerts(db, scan_id: int, page: int = 1, page_size: int = 20) -> list:
    """Results an alert went out for, newest alert first. Only the latest alert per site is kept."""
    get_scan(db, scan_id, admin=True)
    return (
        db.query(ScanResult)
        .filter(ScanResult.scan_id == scan_id, ScanResult.notified_at.isnot(None))
        .order_by(ScanResult.notified_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )


def cart_summary(db, days: int, scan_id: Optional[int] = None, now: Optional[datetime] = None) -> dict:
    """
    Auto-hold outcomes in the last `days`, from what the database records:
    added, failed (with a reason code), and not tried. Why a site was skipped
    (over the cap, sidecar down, no login) is only in the cart_add log events.
    """
    now = now or _now()
    since = now - timedelta(days=days)
    if scan_id is not None:
        get_scan(db, scan_id, admin=True)

    base = db.query(ScanResult).join(Scan, Scan.id == ScanResult.scan_id).filter(Scan.deleted_at.is_(None))
    if scan_id is not None:
        base = base.filter(ScanResult.scan_id == scan_id)
    # A cart-add runs right after the alert; a reactivated site keeps its old
    # first_seen_at but gets a fresh notified_at, so prefer that.
    attempted_at = func.coalesce(ScanResult.notified_at, ScanResult.first_seen_at)
    not_added = ScanResult.cart_added.is_(False)

    added = base.filter(ScanResult.cart_added.is_(True), ScanResult.cart_added_at >= since).count()
    errors = (
        base.filter(not_added, ScanResult.cart_error.isnot(None), attempted_at >= since)
        .with_entities(ScanResult.cart_error)
        .all()
    )
    not_tried = base.filter(
        Scan.auto_book.is_(True), not_added, ScanResult.cart_error.is_(None), attempted_at >= since
    ).count()
    reasons = Counter(classify_cart_error(error) for (error,) in errors)
    return {
        "days": days,
        "added": added,
        "failed": len(errors),
        "not_tried": not_tried,
        "reasons": [{"reason": r, "count": n} for r, n in reasons.most_common()],
    }
