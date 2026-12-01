from db.models import Scan, ScanStatus
from db.session import get_db
import api.database as api_db

WINDOWS = [{"start_date": "2026-07-03", "end_date": "2026-07-06"}]


def _make_scan(user_id, **kwargs):
    with get_db(api_db.get_factory()) as db:
        scan = Scan(user_id=user_id, search_windows=WINDOWS, **kwargs)
        db.add(scan)
        db.flush()
        return scan.id


def test_list_users_requires_admin(auth_client):
    client, _ = auth_client
    resp = client.get("/api/v1/admin/users")
    assert resp.status_code == 403


def test_list_users_returns_all_users_for_admin(admin_client, user_in_db):
    client, _ = admin_client
    resp = client.get("/api/v1/admin/users")
    assert resp.status_code == 200
    emails = {u["email"] for u in resp.json()}
    assert emails == {"admin@example.com", "user@example.com"}


def test_list_users_includes_scan_count(admin_client, user_in_db):
    client, _ = admin_client
    _make_scan(user_in_db["id"])
    resp = client.get("/api/v1/admin/users")
    by_email = {u["email"]: u for u in resp.json()}
    assert by_email["user@example.com"]["scans_used"] == 1
    assert by_email["admin@example.com"]["is_admin"] is True


def test_list_scans_requires_admin(auth_client):
    client, _ = auth_client
    resp = client.get("/api/v1/admin/scans")
    assert resp.status_code == 403


def test_list_scans_returns_scans_across_users(admin_client, user_in_db):
    client, _ = admin_client
    _make_scan(user_in_db["id"])
    resp = client.get("/api/v1/admin/scans")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 1
    assert data[0]["user_email"] == "user@example.com"


def test_pause_scan_requires_admin(auth_client, user_in_db):
    client, _ = auth_client
    scan_id = _make_scan(user_in_db["id"])
    resp = client.post(f"/api/v1/admin/scans/{scan_id}/pause")
    assert resp.status_code == 403


def test_resume_scan_requires_admin(auth_client, user_in_db):
    client, _ = auth_client
    scan_id = _make_scan(user_in_db["id"], status=ScanStatus.paused)
    resp = client.post(f"/api/v1/admin/scans/{scan_id}/resume")
    assert resp.status_code == 403


def test_delete_scan_requires_admin(auth_client, user_in_db):
    client, _ = auth_client
    scan_id = _make_scan(user_in_db["id"])
    resp = client.delete(f"/api/v1/admin/scans/{scan_id}")
    assert resp.status_code == 403


def test_pause_scan_pauses_any_users_scan(admin_client, user_in_db):
    client, _ = admin_client
    scan_id = _make_scan(user_in_db["id"], status=ScanStatus.active)
    resp = client.post(f"/api/v1/admin/scans/{scan_id}/pause")
    assert resp.status_code == 200
    assert resp.json()["status"] == "paused"


def test_resume_scan_resumes_any_users_scan(admin_client, user_in_db):
    client, _ = admin_client
    scan_id = _make_scan(user_in_db["id"], status=ScanStatus.paused)
    resp = client.post(f"/api/v1/admin/scans/{scan_id}/resume")
    assert resp.status_code == 200
    assert resp.json()["status"] == "active"


def test_delete_scan_deletes_any_users_scan(admin_client, user_in_db):
    client, _ = admin_client
    scan_id = _make_scan(user_in_db["id"])
    resp = client.delete(f"/api/v1/admin/scans/{scan_id}")
    assert resp.status_code == 204
    with get_db(api_db.get_factory()) as db:
        scan = db.query(Scan).filter(Scan.id == scan_id).first()
        assert scan.deleted_at is not None


def test_pause_missing_scan_returns_404(admin_client):
    client, _ = admin_client
    resp = client.post("/api/v1/admin/scans/9999/pause")
    assert resp.status_code == 404


def test_get_scan_detail_requires_admin(auth_client, user_in_db):
    client, _ = auth_client
    scan_id = _make_scan(user_in_db["id"])
    resp = client.get(f"/api/v1/admin/scans/{scan_id}")
    assert resp.status_code == 403


def test_get_scan_detail_returns_full_config_and_owner_email(admin_client, user_in_db):
    client, _ = admin_client
    scan_id = _make_scan(user_in_db["id"], name="Yosemite trip", nights=2)
    resp = client.get(f"/api/v1/admin/scans/{scan_id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == scan_id
    assert data["user_email"] == "user@example.com"
    assert data["name"] == "Yosemite trip"
    assert data["nights"] == 2
    assert data["search_windows"] == [{**WINDOWS[0], "expired": True}]


def test_get_scan_detail_returns_404_for_missing_scan(admin_client):
    client, _ = admin_client
    resp = client.get("/api/v1/admin/scans/9999")
    assert resp.status_code == 404


def test_list_scan_runs_requires_admin(auth_client, user_in_db):
    client, _ = auth_client
    scan_id = _make_scan(user_in_db["id"])
    resp = client.get(f"/api/v1/admin/scans/{scan_id}/runs")
    assert resp.status_code == 403


def test_list_scan_runs_returns_runs_for_any_users_scan(admin_client, scan_with_runs):
    client, _ = admin_client
    resp = client.get(f"/api/v1/admin/scans/{scan_with_runs.id}/runs")
    assert resp.status_code == 200
    assert len(resp.json()) == 3


def test_list_scan_runs_respects_page_size(admin_client, scan_with_runs):
    client, _ = admin_client
    resp = client.get(f"/api/v1/admin/scans/{scan_with_runs.id}/runs?page=1&page_size=2")
    assert resp.status_code == 200
    assert len(resp.json()) == 2


def test_list_scan_runs_returns_404_for_missing_scan(admin_client):
    client, _ = admin_client
    resp = client.get("/api/v1/admin/scans/9999/runs")
    assert resp.status_code == 404


# --- Observability (#141) ---

import pytest
from datetime import datetime, date, timedelta, timezone
from db.models import ScanOutcome, ScanResult, ScanRun


@pytest.mark.parametrize("path", [
    "/api/v1/admin/config",
    "/api/v1/admin/cart-summary",
    "/api/v1/admin/scans/1/results",
    "/api/v1/admin/scans/1/alerts",
    "/api/v1/admin/scans/1/cart-summary",
])
def test_new_admin_endpoints_require_admin(auth_client, path):
    client, _ = auth_client
    assert client.get(path).status_code == 403


def _add_runs(scan_id, outcomes):
    now = datetime.now(timezone.utc)
    with get_db(api_db.get_factory()) as db:
        for i, outcome in enumerate(outcomes):
            at = now - timedelta(minutes=5 + i * 10)
            db.add(ScanRun(scan_id=scan_id, started_at=at, finished_at=at, outcome=outcome))


def _add_result(scan_id, **kw):
    now = datetime.now(timezone.utc)
    fields = dict(
        scan_run_id=1, scan_id=scan_id, campsite_id="1", facility_name="F", site_name="Site 1",
        campsite_type="TENT", booking_date=date(2026, 7, 3), booking_end_date=date(2026, 7, 4),
        booking_url="https://x", first_seen_at=now, last_seen_at=now,
    )
    fields.update(kw)
    with get_db(api_db.get_factory()) as db:
        db.add(ScanResult(**fields))


def test_list_scans_reports_health(admin_client, user_in_db):
    client, _ = admin_client
    failing = _make_scan(user_in_db["id"], name="failing")
    fine = _make_scan(user_in_db["id"], name="fine")
    _add_runs(failing, [ScanOutcome.error] * 3)
    _add_runs(fine, [ScanOutcome.success, ScanOutcome.no_results])
    rows = {s["name"]: s for s in client.get("/api/v1/admin/scans").json()}
    assert rows["failing"]["failing"] is True
    assert rows["failing"]["checks_ok_24h"] == 0
    assert rows["fine"]["failing"] is False
    assert rows["fine"]["checks_ok_24h"] == 100
    assert rows["fine"]["last_run_at"] is not None
    assert rows["fine"]["next_run_at"] is not None
    assert rows["fine"]["auto_book"] is False


def test_list_scans_filters_by_owner(admin_client, user_in_db, admin_in_db):
    client, _ = admin_client
    _make_scan(user_in_db["id"], name="theirs")
    _make_scan(admin_in_db["id"], name="mine")
    rows = client.get(f"/api/v1/admin/scans?owner_id={user_in_db['id']}").json()
    assert [s["name"] for s in rows] == ["theirs"]


def test_admin_sees_another_users_results_and_alerts(admin_client, user_in_db):
    client, _ = admin_client
    scan_id = _make_scan(user_in_db["id"])
    sent = datetime.now(timezone.utc) - timedelta(minutes=3)
    _add_result(scan_id, campsite_id="1", site_name="alerted", notified=True, notified_at=sent)
    _add_result(scan_id, campsite_id="2", site_name="quiet")
    results = client.get(f"/api/v1/admin/scans/{scan_id}/results").json()
    assert {r["site_name"] for r in results} == {"alerted", "quiet"}
    alerts = client.get(f"/api/v1/admin/scans/{scan_id}/alerts").json()
    assert [a["site_name"] for a in alerts] == ["alerted"]
    assert alerts[0]["notified_at"] is not None


def test_cart_summary_per_scan_and_overall(admin_client, user_in_db):
    client, _ = admin_client
    scan_id = _make_scan(user_in_db["id"], auto_book=True)
    now = datetime.now(timezone.utc)
    _add_result(scan_id, campsite_id="1", cart_added=True, cart_added_at=now)
    _add_result(scan_id, campsite_id="2", cart_error="Add to Cart is disabled", notified_at=now)
    per_scan = client.get(f"/api/v1/admin/scans/{scan_id}/cart-summary").json()
    assert (per_scan["days"], per_scan["added"], per_scan["failed"]) == (7, 1, 1)
    assert per_scan["reasons"] == [{"reason": "button_disabled", "count": 1}]
    overall = client.get("/api/v1/admin/cart-summary").json()
    assert (overall["days"], overall["added"], overall["failed"]) == (1, 1, 1)


def test_unknown_scan_is_404_for_the_new_endpoints(admin_client):
    client, _ = admin_client
    for path in ("results", "alerts", "cart-summary"):
        assert client.get(f"/api/v1/admin/scans/999/{path}").status_code == 404


def test_config_hides_grafana_until_it_is_set(admin_client, monkeypatch):
    client, _ = admin_client
    from config.settings import get_settings
    assert client.get("/api/v1/admin/config").json()["grafana_url"] is None
    monkeypatch.setattr(get_settings(), "grafana_url", "https://example.grafana.net/")
    body = client.get("/api/v1/admin/config").json()
    assert body["grafana_url"] == "https://example.grafana.net"
    assert body["grafana_logs_datasource_uid"] == "grafanacloud-logs"
    assert body["grafana_logs_container"] == "campbuddy-app-1"
