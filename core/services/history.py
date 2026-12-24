from datetime import datetime, timezone, timedelta, time
from typing import Optional
from sqlalchemy import case, func
from db.models import ScanRun, ScanResult, ScanOutcome, ScanStatus
from core.services.scans import get_scan
from core.services.exceptions import NotFound


def _now():
    return datetime.now(timezone.utc)


def next_check_at(scan, last_started: Optional[datetime], now: Optional[datetime] = None) -> Optional[datetime]:
    """When the scheduler checks next: never for an idle scan, at once for a new one."""
    if scan.status != ScanStatus.active:
        return None
    now = now or _now()
    if last_started is None:
        return now
    if last_started.tzinfo is None:
        last_started = last_started.replace(tzinfo=timezone.utc)
    return max(now, last_started + timedelta(seconds=scan.polling_interval))


def _filtered_runs_query(db, scan_id: int, outcome=None, started_after=None):
    q = db.query(ScanRun).filter(ScanRun.scan_id == scan_id)
    if outcome is not None:
        q = q.filter(ScanRun.outcome == outcome)
    if started_after is not None:
        q = q.filter(ScanRun.started_at >= started_after)
    return q


def list_runs(
    db, scan_id: int, user_id: Optional[int] = None, page: int = 1, page_size: int = 20,
    outcome=None, started_after=None, *, admin: bool = False,
) -> list:
    get_scan(db, scan_id, user_id, admin=admin)
    q = _filtered_runs_query(db, scan_id, outcome, started_after)
    return (
        q.order_by(ScanRun.started_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )


def count_runs(db, scan_id: int, user_id: int, outcome=None, started_after=None) -> int:
    get_scan(db, scan_id, user_id)
    return _filtered_runs_query(db, scan_id, outcome, started_after).count()


def list_run_results(db, scan_id: int, run_id: int, user_id: int) -> list:
    get_scan(db, scan_id, user_id)
    run = (
        db.query(ScanRun)
        .filter(ScanRun.id == run_id, ScanRun.scan_id == scan_id)
        .first()
    )
    if run is None:
        raise NotFound(f"Run {run_id} not found for scan {scan_id}")
    return (
        db.query(ScanResult)
        .filter(ScanResult.scan_run_id == run_id)
        .order_by(ScanResult.first_seen_at.desc())
        .all()
    )


def list_results(
    db, scan_id: int, user_id: Optional[int] = None, page: int = 1, page_size: int = 20, *, admin: bool = False,
) -> list:
    get_scan(db, scan_id, user_id, admin=admin)
    return (
        db.query(ScanResult)
        .filter(ScanResult.scan_id == scan_id)
        .order_by(ScanResult.first_seen_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )


def stats(db, scan_id: int, user_id: int) -> dict:
    scan = get_scan(db, scan_id, user_id)
    sites_found = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).count()
    in_cart = (
        db.query(ScanResult)
        .filter(ScanResult.scan_id == scan_id, ScanResult.cart_added.is_(True))
        .count()
    )
    # Totals in SQL: loading every run took 2 s and 140 MB for a year of
    # 5-minute checks (#156).
    of_scan = ScanRun.scan_id == scan_id
    total_runs, successful, hits = db.query(
        func.count(ScanRun.id),
        func.coalesce(func.sum(case((ScanRun.outcome.in_([ScanOutcome.success, ScanOutcome.no_results]), 1), else_=0)), 0),
        func.coalesce(func.sum(case((ScanRun.sites_found > 0, 1), else_=0)), 0),
    ).filter(of_scan).one()
    success_rate = round(successful / total_runs * 100) if total_runs else 0
    hit_rate = round(hits / total_runs * 100) if total_runs else 0

    newest_first = (ScanRun.started_at.desc(), ScanRun.id.desc())
    latest_run = db.query(ScanRun).filter(of_scan).order_by(*newest_first).first()
    next_run_at = next_check_at(scan, latest_run.started_at if latest_run else None)

    last_finished_run = (
        db.query(ScanRun).filter(of_scan, ScanRun.finished_at.isnot(None)).order_by(*newest_first).first()
    )
    last_run_duration_seconds = (
        (last_finished_run.finished_at - last_finished_run.started_at).total_seconds()
        if last_finished_run else None
    )

    return {
        "sites_found": sites_found,
        "in_cart": in_cart,
        "total_runs": total_runs,
        "success_rate": success_rate,
        "hit_rate": hit_rate,
        "next_run_at": next_run_at,
        "last_run_duration_seconds": last_run_duration_seconds,
    }


def daily_stats(db, scan_id: int, user_id: int, days: int = 30) -> list:
    get_scan(db, scan_id, user_id)
    today = _now().date()
    first_day = today - timedelta(days=days - 1)
    window_start = datetime.combine(first_day, time.min, tzinfo=timezone.utc)
    buckets = {
        first_day + timedelta(days=i): {
            "runs": 0, "successes": 0, "no_results": 0, "errors": 0, "new_sites": 0,
        }
        for i in range(days)
    }

    runs = _filtered_runs_query(db, scan_id, started_after=window_start).all()
    for run in runs:
        bucket = buckets.get(run.started_at.astimezone(timezone.utc).date())
        if bucket is None:
            continue
        bucket["runs"] += 1
        if run.outcome == ScanOutcome.success:
            bucket["successes"] += 1
        elif run.outcome == ScanOutcome.no_results:
            bucket["no_results"] += 1
        elif run.outcome == ScanOutcome.error:
            bucket["errors"] += 1

    first_seen = (
        db.query(ScanResult.first_seen_at)
        .filter(ScanResult.scan_id == scan_id, ScanResult.first_seen_at >= window_start)
        .all()
    )
    for (seen_at,) in first_seen:
        bucket = buckets.get(seen_at.astimezone(timezone.utc).date())
        if bucket is not None:
            bucket["new_sites"] += 1

    return [{"date": day, **counts} for day, counts in buckets.items()]


# Runs older than this that found nothing are deleted once a day (#156).
# A year, not 90 days: in production 90 days would have deleted 30k of 34k
# runs on the first pass, while the whole database is 6 MB. A year caps
# growth without taking away history people may still look at.
KEEP_RUNS_DAYS = 365


def prune_old_runs(db, keep_days: int = KEEP_RUNS_DAYS) -> int:
    """Delete runs older than keep_days that no result points at. Returns how many."""
    cutoff = _now() - timedelta(days=keep_days)
    has_results = db.query(ScanResult.id).filter(ScanResult.scan_run_id == ScanRun.id).exists()
    deleted = (
        db.query(ScanRun)
        .filter(ScanRun.started_at < cutoff, ~has_results)
        .delete(synchronize_session=False)
    )
    db.flush()
    return deleted
