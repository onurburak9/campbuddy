from datetime import date, datetime, timedelta, timezone

import pytest

from core.services import admin_insights as insights
from core.services.exceptions import NotFound
from core.services.scans import list_all_scans
from db.models import Scan, ScanOutcome, ScanResult, ScanRun, ScanStatus
from tests.services.conftest import make_user

WINDOWS = [{"start_date": "2026-07-03", "end_date": "2026-07-06"}]
NOW = datetime.now(timezone.utc)
E, S, N = ScanOutcome.error, ScanOutcome.success, ScanOutcome.no_results


def _scan(db, user, **kw):
    scan = Scan(user_id=user.id, search_windows=WINDOWS, **kw)
    db.add(scan)
    db.flush()
    return scan


def _runs(db, scan, outcomes, *, newest_minutes_ago=5, step_minutes=10):
    """Adds runs with `outcomes` given newest first; None is a run still going."""
    for i, outcome in enumerate(outcomes):
        at = NOW - timedelta(minutes=newest_minutes_ago + i * step_minutes)
        db.add(ScanRun(scan_id=scan.id, started_at=at, finished_at=None if outcome is None else at, outcome=outcome))
    db.flush()


def _health(db, scan):
    scans = [s for s in list_all_scans(db) if s.id == scan.id]
    return insights.scan_health(db, scans, now=NOW)[scan.id]


class TestIsFailing:
    @pytest.mark.parametrize(
        "last, ok, total, expected",
        [
            ([E, E, E], 1, 5, True),           # exactly three errors in a row
            ([E, E, S], 2, 3, False),          # two errors, then one went through
            ([E, E], 0, 2, False),             # too few checks to call it
            ([E, E, S], 0, 3, False),          # 0% but under the minimum of 4 checks
            ([S, E, E], 1, 4, True),           # 25% over 4 checks
            ([S, E, S], 2, 4, False),          # exactly 50% is not under half
        ],
    )
    def test_rule(self, last, ok, total, expected):
        assert insights.is_failing(ScanStatus.active, last, ok, total) is expected

    def test_a_paused_scan_is_never_failing(self):
        assert insights.is_failing(ScanStatus.paused, [E, E, E], 0, 10) is False


class TestScanHealth:
    def test_counts_finished_checks_and_treats_nothing_found_as_ok(self, db):
        user = make_user(db)
        scan = _scan(db, user, status=ScanStatus.active)
        _runs(db, scan, [None, S, N, E, N])  # the running check is ignored
        health = _health(db, scan)
        assert health.checks_ok_24h == 75
        assert health.failing is False
        assert health.last_run_at is not None

    def test_flags_three_errors_in_a_row(self, db):
        scan = _scan(db, make_user(db), status=ScanStatus.active)
        _runs(db, scan, [E, E, E, S, S, S, S])
        assert _health(db, scan).failing is True

    def test_ignores_checks_older_than_a_day(self, db):
        scan = _scan(db, make_user(db), status=ScanStatus.active)
        _runs(db, scan, [S], newest_minutes_ago=5)
        _runs(db, scan, [E, E, E, E], newest_minutes_ago=60 * 30)
        health = _health(db, scan)
        assert health.checks_ok_24h == 100
        assert health.failing is False

    def test_no_checks_yet(self, db):
        scan = _scan(db, make_user(db), status=ScanStatus.active)
        health = _health(db, scan)
        assert health.checks_ok_24h is None
        assert health.last_run_at is None
        assert health.next_run_at == NOW
        assert health.failing is False

    def test_next_check_follows_the_interval_and_stops_when_paused(self, db):
        user = make_user(db)
        active = _scan(db, user, status=ScanStatus.active, polling_interval=3600)
        paused = _scan(db, user, status=ScanStatus.paused)
        _runs(db, active, [S], newest_minutes_ago=10)
        _runs(db, paused, [E, E, E])
        health = insights.scan_health(db, list_all_scans(db), now=NOW)
        assert health[active.id].next_run_at == pytest.approx(NOW + timedelta(minutes=50), abs=timedelta(seconds=1))
        assert health[paused.id].next_run_at is None
        assert health[paused.id].failing is False

    def test_keeps_scans_apart(self, db):
        user = make_user(db)
        good, bad = _scan(db, user), _scan(db, user)
        _runs(db, good, [S, S, S])
        _runs(db, bad, [E, E, E])
        health = insights.scan_health(db, list_all_scans(db), now=NOW)
        assert (health[good.id].failing, health[bad.id].failing) == (False, True)
        assert (health[good.id].checks_ok_24h, health[bad.id].checks_ok_24h) == (100, 0)


def _result(db, scan, **kw):
    fields = dict(
        scan_run_id=1, scan_id=scan.id, campsite_id=str(kw.pop("campsite_id", "1")), facility_name="F",
        site_name="S", campsite_type="TENT", booking_date=date(2026, 7, 3), booking_end_date=date(2026, 7, 4),
        booking_url="https://x", first_seen_at=NOW - timedelta(hours=1), last_seen_at=NOW,
    )
    fields.update(kw)
    row = ScanResult(**fields)
    db.add(row)
    db.flush()
    return row


class TestCartSummary:
    def test_counts_added_failed_and_not_tried(self, db):
        scan = _scan(db, make_user(db), auto_book=True)
        _result(db, scan, campsite_id=1, cart_added=True, cart_added_at=NOW - timedelta(hours=1))
        _result(db, scan, campsite_id=2, cart_error="Add to Cart is disabled for these dates")
        _result(db, scan, campsite_id=3, cart_error="Add to Cart is disabled")
        _result(db, scan, campsite_id=4, cart_error="")
        _result(db, scan, campsite_id=5)  # over the cap, sidecar down, or no login
        summary = insights.cart_summary(db, days=1, scan_id=scan.id, now=NOW)
        assert (summary["added"], summary["failed"], summary["not_tried"]) == (1, 3, 1)
        assert summary["reasons"] == [{"reason": "button_disabled", "count": 2}, {"reason": "unknown", "count": 1}]

    def test_leaves_out_what_happened_before_the_window(self, db):
        scan = _scan(db, make_user(db), auto_book=True)
        old = NOW - timedelta(days=3)
        _result(db, scan, campsite_id=1, cart_added=True, cart_added_at=old, first_seen_at=old)
        _result(db, scan, campsite_id=2, cart_error="disabled", first_seen_at=old, notified_at=old)
        summary = insights.cart_summary(db, days=1, scan_id=scan.id, now=NOW)
        assert (summary["added"], summary["failed"], summary["not_tried"]) == (0, 0, 0)

    def test_a_site_that_came_back_counts_by_its_new_alert(self, db):
        # Reactivated: first_seen_at stays old, notified_at is fresh.
        scan = _scan(db, make_user(db), auto_book=True)
        _result(db, scan, cart_error="disabled", first_seen_at=NOW - timedelta(days=5), notified_at=NOW - timedelta(minutes=5))
        assert insights.cart_summary(db, days=1, scan_id=scan.id, now=NOW)["failed"] == 1

    def test_not_tried_only_counts_scans_with_auto_hold_on(self, db):
        user = make_user(db)
        _result(db, _scan(db, user, auto_book=False))
        _result(db, _scan(db, user, auto_book=True))
        assert insights.cart_summary(db, days=1, now=NOW)["not_tried"] == 1

    def test_ignores_deleted_scans_and_rejects_unknown_ones(self, db):
        scan = _scan(db, make_user(db), auto_book=True, deleted_at=NOW)
        _result(db, scan, cart_added=True, cart_added_at=NOW)
        assert insights.cart_summary(db, days=1, now=NOW)["added"] == 0
        with pytest.raises(NotFound):
            insights.cart_summary(db, days=1, scan_id=scan.id, now=NOW)


class TestAlerts:
    def test_lists_notified_results_newest_alert_first(self, db):
        scan = _scan(db, make_user(db))
        _result(db, scan, campsite_id=1, site_name="older", notified=True, notified_at=NOW - timedelta(hours=2))
        _result(db, scan, campsite_id=2, site_name="newer", notified=True, notified_at=NOW - timedelta(minutes=2))
        _result(db, scan, campsite_id=3, site_name="never sent")
        assert [r.site_name for r in insights.list_alerts(db, scan.id)] == ["newer", "older"]
