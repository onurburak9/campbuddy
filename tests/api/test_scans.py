import pytest
from db.models import Scan, ScanStatus, User
from db.session import get_db
import api.database as api_db
from api.auth import hash_password

WINDOWS = [{"start_date": "2026-07-03", "end_date": "2026-07-06"}]


def _make_scan(user_id, **kwargs):
    with get_db(api_db.get_factory()) as db:
        scan = Scan(user_id=user_id, search_windows=WINDOWS, **kwargs)
        db.add(scan)
        db.flush()
        return scan.id


def test_list_scans_returns_empty_for_new_user(auth_client):
    client, _ = auth_client
    resp = client.get("/api/v1/scans")
    assert resp.status_code == 200
    assert resp.json() == []


def test_create_scan_returns_201(auth_client):
    client, _ = auth_client
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS, "nights": 2})
    assert resp.status_code == 201
    data = resp.json()
    assert data["nights"] == 2
    assert data["status"] == "active"


def test_create_scan_enforces_limit(auth_client):
    client, info = auth_client
    with get_db(api_db.get_factory()) as db:
        user = db.query(User).filter(User.id == info["id"]).first()
        user.scan_limit = 1
    client.post("/api/v1/scans", json={"search_windows": WINDOWS})
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS})
    assert resp.status_code == 409


def test_create_scan_includes_defaults(auth_client):
    """Create with only search_windows — defaults for polling_interval, nights, etc. are included."""
    client, _ = auth_client
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS})
    assert resp.status_code == 201
    data = resp.json()
    assert data["polling_interval"] == 300
    assert data["nights"] == 1
    assert data["provider"] == "RecreationDotGov"


def test_create_scan_rejects_invalid_provider(auth_client):
    client, _ = auth_client
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS, "provider": "FakeProvider"})
    assert resp.status_code == 422


def test_create_scan_rejects_low_polling_interval(auth_client):
    client, _ = auth_client
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS, "polling_interval": 10})
    assert resp.status_code == 422


def test_create_scan_rejects_zero_nights(auth_client):
    client, _ = auth_client
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS, "nights": 0})
    assert resp.status_code == 422


def test_create_scan_rejects_invalid_search_window(auth_client):
    client, _ = auth_client
    resp = client.post("/api/v1/scans", json={"search_windows": [{"start_date": "2026-07-06", "end_date": "2026-07-03"}]})
    assert resp.status_code == 422


def test_create_scan_rejects_empty_search_windows(auth_client):
    client, _ = auth_client
    resp = client.post("/api/v1/scans", json={"search_windows": []})
    assert resp.status_code == 422


def test_create_scan_rejects_invalid_day_of_week(auth_client):
    client, _ = auth_client
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS, "days_of_week": [0, 7]})
    assert resp.status_code == 422


def test_create_scan_accepts_equipment_types(auth_client):
    client, _ = auth_client
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS, "equipment_types": ["tent", "horse"]})
    assert resp.status_code == 201
    assert resp.json()["equipment_types"] == ["tent", "horse"]


def test_create_scan_defaults_equipment_types_to_null(auth_client):
    client, _ = auth_client
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS})
    assert resp.status_code == 201
    assert resp.json()["equipment_types"] is None


def test_create_scan_rejects_invalid_equipment_type(auth_client):
    client, _ = auth_client
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS, "equipment_types": ["unicycle"]})
    assert resp.status_code == 422


def test_get_scan_returns_scan(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.get(f"/api/v1/scans/{scan_id}")
    assert resp.status_code == 200
    assert resp.json()["id"] == scan_id


def test_get_scan_returns_404_for_wrong_owner(auth_client):
    client, _ = auth_client
    with get_db(api_db.get_factory()) as db:
        other = User(email="other@e.com", hashed_password=hash_password("pw"), scan_limit=5)
        db.add(other)
        db.flush()
        other_id = other.id
    scan_id = _make_scan(other_id)
    resp = client.get(f"/api/v1/scans/{scan_id}")
    assert resp.status_code == 404


def test_get_scan_returns_404_for_missing(auth_client):
    client, _ = auth_client
    resp = client.get("/api/v1/scans/9999")
    assert resp.status_code == 404


def test_update_scan_changes_nights(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.patch(f"/api/v1/scans/{scan_id}", json={"nights": 3})
    assert resp.status_code == 200
    assert resp.json()["nights"] == 3


def test_update_scan_changes_equipment_types(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.patch(f"/api/v1/scans/{scan_id}", json={"equipment_types": ["rv"]})
    assert resp.status_code == 200
    assert resp.json()["equipment_types"] == ["rv"]


def test_update_scan_rejects_invalid_equipment_type(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.patch(f"/api/v1/scans/{scan_id}", json={"equipment_types": ["unicycle"]})
    assert resp.status_code == 422


def test_patch_scan_ignores_status_field(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.patch(f"/api/v1/scans/{scan_id}", json={"status": "paused", "nights": 3})
    assert resp.status_code == 200
    assert resp.json()["status"] == "active"
    assert resp.json()["nights"] == 3


def test_delete_scan_soft_deletes(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.delete(f"/api/v1/scans/{scan_id}")
    assert resp.status_code == 204
    resp2 = client.get(f"/api/v1/scans/{scan_id}")
    assert resp2.status_code == 404


def test_pause_scan(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.post(f"/api/v1/scans/{scan_id}/pause")
    assert resp.status_code == 200
    assert resp.json()["status"] == "paused"


def test_pause_already_paused_scan_returns_409(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"], status=ScanStatus.paused)
    resp = client.post(f"/api/v1/scans/{scan_id}/pause")
    assert resp.status_code == 409


def test_resume_scan(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"], status=ScanStatus.paused)
    resp = client.post(f"/api/v1/scans/{scan_id}/resume")
    assert resp.status_code == 200
    assert resp.json()["status"] == "active"


def test_resume_active_scan_returns_409(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.post(f"/api/v1/scans/{scan_id}/resume")
    assert resp.status_code == 409


def test_list_runs_returns_empty(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.get(f"/api/v1/scans/{scan_id}/runs")
    assert resp.status_code == 200
    assert resp.json() == []


def test_list_results_returns_empty(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.get(f"/api/v1/scans/{scan_id}/results")
    assert resp.status_code == 200
    assert resp.json() == []


def test_get_stats_returns_zeros_for_new_scan(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.get(f"/api/v1/scans/{scan_id}/stats")
    assert resp.status_code == 200
    data = resp.json()
    assert data["sites_found"] == 0
    assert data["in_cart"] == 0
    assert data["total_runs"] == 0
    assert data["success_rate"] == 0


def test_get_stats_returns_404_for_wrong_owner(auth_client):
    client, _ = auth_client
    with get_db(api_db.get_factory()) as db:
        other = User(email="other2@e.com", hashed_password=hash_password("pw"), scan_limit=5)
        db.add(other)
        db.flush()
        other_id = other.id
    scan_id = _make_scan(other_id)
    resp = client.get(f"/api/v1/scans/{scan_id}/stats")
    assert resp.status_code == 404


def test_get_stats_returns_404_for_missing_scan(auth_client):
    client, _ = auth_client
    resp = client.get("/api/v1/scans/9999/stats")
    assert resp.status_code == 404


def test_get_stats_requires_auth(client):
    resp = client.get("/api/v1/scans/1/stats")
    assert resp.status_code == 401


def test_all_scan_routes_require_auth(client):
    for path in [
        "/api/v1/scans",
        "/api/v1/scans/1",
        "/api/v1/scans/1/runs",
        "/api/v1/scans/1/runs/count",
        "/api/v1/scans/1/results",
        "/api/v1/scans/1/stats",
        "/api/v1/scans/1/stats/daily",
    ]:
        resp = client.get(path)
        assert resp.status_code == 401, f"GET {path} should return 401"
    for path in ["/api/v1/scans"]:
        resp = client.post(path, json={"search_windows": WINDOWS})
        assert resp.status_code == 401, f"POST {path} should return 401"
    for path in [
        "/api/v1/scans/1/pause",
        "/api/v1/scans/1/resume",
    ]:
        resp = client.post(path)
        assert resp.status_code == 401, f"POST {path} should return 401"
    resp = client.patch("/api/v1/scans/1", json={"nights": 2})
    assert resp.status_code == 401, "PATCH /api/v1/scans/1 should return 401"
    resp = client.delete("/api/v1/scans/1")
    assert resp.status_code == 401, "DELETE /api/v1/scans/1 should return 401"


def test_runs_outcome_filter(auth_client, scan_with_runs):
    client, _ = auth_client
    r = client.get(f"/api/v1/scans/{scan_with_runs.id}/runs?outcome=success")
    assert r.status_code == 200
    assert all(item["outcome"] == "success" for item in r.json())


def test_runs_count_endpoint(auth_client, scan_with_runs):
    client, _ = auth_client
    r = client.get(f"/api/v1/scans/{scan_with_runs.id}/runs/count")
    assert r.status_code == 200
    assert r.json() == {"total": 3}


def test_runs_count_respects_outcome_filter(auth_client, scan_with_runs):
    client, _ = auth_client
    r = client.get(f"/api/v1/scans/{scan_with_runs.id}/runs/count?outcome=no_results")
    assert r.status_code == 200
    assert r.json() == {"total": 1}


def test_run_results_endpoint(auth_client, scan_with_results):
    client, _ = auth_client
    scan, run = scan_with_results
    r = client.get(f"/api/v1/scans/{scan.id}/runs/{run.id}/results")
    assert r.status_code == 200
    body = r.json()
    assert body and all(item["scan_run_id"] == run.id for item in body)


def test_run_results_404_for_unknown_run(auth_client, scan_with_results):
    client, _ = auth_client
    scan, _ = scan_with_results
    r = client.get(f"/api/v1/scans/{scan.id}/runs/999999/results")
    assert r.status_code == 404


def _give_recgov_creds(user_id):
    with get_db(api_db.get_factory()) as db:
        user = db.query(User).filter(User.id == user_id).first()
        user.recreationgov_email = "rg@example.com"
        user.recreationgov_password = "enc"


def test_create_scan_autobook_without_creds_returns_422(admin_client):
    client, _ = admin_client
    resp = client.post("/api/v1/scans", json={
        "search_windows": WINDOWS,
        "auto_book": True,
    })
    assert resp.status_code == 422


def test_create_scan_autobook_admin_with_creds_returns_201(admin_client):
    client, info = admin_client
    _give_recgov_creds(info["id"])
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS, "auto_book": True})
    assert resp.status_code == 201
    assert resp.json()["auto_book"] is True


def test_create_scan_autobook_non_admin_returns_403(auth_client):
    client, info = auth_client
    _give_recgov_creds(info["id"])
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS, "auto_book": True})
    assert resp.status_code == 403


def test_update_scan_enable_autobook_non_admin_returns_403(auth_client):
    client, info = auth_client
    _give_recgov_creds(info["id"])
    scan_id = _make_scan(info["id"])
    resp = client.patch(f"/api/v1/scans/{scan_id}", json={"auto_book": True})
    assert resp.status_code == 403


def test_update_scan_non_admin_sending_auto_book_false_returns_200(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.patch(f"/api/v1/scans/{scan_id}", json={"name": "x", "auto_book": False})
    assert resp.status_code == 200
    assert resp.json()["auto_book"] is False


def test_create_scan_rejects_nights_longer_than_window(auth_client):
    client, _ = auth_client
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS, "nights": 10})
    assert resp.status_code == 422


def test_update_scan_rejects_nights_longer_than_window(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.patch(f"/api/v1/scans/{scan_id}", json={"nights": 10})
    assert resp.status_code == 422


def test_runs_started_after_filter(auth_client, scan_with_runs):
    client, _ = auth_client
    scan = scan_with_runs
    from datetime import datetime, timezone, timedelta
    from urllib.parse import urlencode
    cutoff_dt = datetime.now(timezone.utc) - timedelta(days=1)
    cutoff = cutoff_dt.isoformat()
    params = urlencode({"started_after": cutoff})
    r = client.get(f"/api/v1/scans/{scan.id}/runs?{params}")
    assert r.status_code == 200
    for item in r.json():
        assert item["started_at"] >= cutoff


def test_results_endpoint_includes_campground_identifiers(auth_client):
    from db.models import ScanRun, ScanResult
    from datetime import datetime, timezone, date
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    with get_db(api_db.get_factory()) as db:
        run = ScanRun(scan_id=scan_id, started_at=datetime.now(timezone.utc), sites_found=1)
        db.add(run)
        db.flush()
        result = ScanResult(
            scan_run_id=run.id, scan_id=scan_id, campsite_id="1",
            facility_id="232447", facility_name="Upper Pines Campground",
            recreation_area_id="2991", recreation_area="Yosemite National Park",
            site_name="Site 1", campsite_type="TENT",
            booking_date=date(2026, 7, 3), booking_end_date=date(2026, 7, 6),
            booking_url="https://example.com",
            first_seen_at=datetime.now(timezone.utc), last_seen_at=datetime.now(timezone.utc),
        )
        db.add(result)
        db.flush()
    r = client.get(f"/api/v1/scans/{scan_id}/results")
    assert r.status_code == 200
    body = r.json()[0]
    assert body["facility_id"] == "232447"
    assert body["recreation_area_id"] == "2991"
    assert body["recreation_area"] == "Yosemite National Park"


def test_results_endpoint_returns_null_identifiers_for_legacy_rows(auth_client, scan_with_results):
    client, _ = auth_client
    scan, _ = scan_with_results
    r = client.get(f"/api/v1/scans/{scan.id}/results")
    assert r.status_code == 200
    body = r.json()[0]
    assert body["facility_id"] is None
    assert body["recreation_area_id"] is None
    assert body["recreation_area"] is None


def test_get_stats_includes_next_run_and_duration_fields(auth_client):
    client, _ = auth_client
    create = client.post("/api/v1/scans", json={"search_windows": WINDOWS})
    scan_id = create.json()["id"]
    resp = client.get(f"/api/v1/scans/{scan_id}/stats")
    assert resp.status_code == 200
    data = resp.json()
    assert "next_run_at" in data
    assert data["next_run_at"] is not None  # never-run active scan → "now"
    assert data["last_run_duration_seconds"] is None


def test_get_daily_stats_returns_requested_number_of_buckets(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.get(f"/api/v1/scans/{scan_id}/stats/daily?days=14")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 14
    assert set(data[0]) == {"date", "runs", "successes", "no_results", "errors", "new_sites"}


def test_get_daily_stats_defaults_to_30_days(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.get(f"/api/v1/scans/{scan_id}/stats/daily")
    assert resp.status_code == 200
    assert len(resp.json()) == 30


@pytest.mark.parametrize("days", [0, 91])
def test_get_daily_stats_rejects_out_of_range_days(auth_client, days):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.get(f"/api/v1/scans/{scan_id}/stats/daily?days={days}")
    assert resp.status_code == 422


def test_get_daily_stats_returns_404_for_missing_scan(auth_client):
    client, _ = auth_client
    resp = client.get("/api/v1/scans/9999/stats/daily")
    assert resp.status_code == 404


def _add_runs(scan_id, *started_ats):
    from db.models import ScanRun, ScanOutcome
    with get_db(api_db.get_factory()) as db:
        db.add_all([
            ScanRun(scan_id=scan_id, started_at=t, finished_at=t, outcome=ScanOutcome.no_results)
            for t in started_ats
        ])


def test_scan_without_runs_has_null_last_run_at(auth_client):
    client, info = auth_client
    _make_scan(info["id"])
    resp = client.get("/api/v1/scans")
    assert resp.json()[0]["last_run_at"] is None


def test_list_scans_reports_each_scans_newest_run(auth_client):
    from datetime import datetime, timedelta, timezone
    client, info = auth_client
    now = datetime(2026, 11, 30, 12, 0, tzinfo=timezone.utc)
    first = _make_scan(info["id"])
    second = _make_scan(info["id"])
    # Newest run inserted in the middle, and the two scans' runs interleave.
    _add_runs(first, now - timedelta(hours=2), now, now - timedelta(hours=1))
    _add_runs(second, now - timedelta(minutes=30))

    by_id = {s["id"]: s for s in client.get("/api/v1/scans").json()}

    assert by_id[first]["last_run_at"] == "2026-11-30T12:00:00+00:00"
    assert by_id[second]["last_run_at"] == "2026-11-30T11:30:00+00:00"


def test_single_scan_endpoints_include_last_run_at(auth_client):
    from datetime import datetime, timezone
    client, _ = auth_client
    created = client.post("/api/v1/scans", json={"search_windows": WINDOWS})
    assert created.status_code == 201
    assert created.json()["last_run_at"] is None

    scan_id = created.json()["id"]
    _add_runs(scan_id, datetime(2026, 11, 30, 9, 15, tzinfo=timezone.utc))

    expected = "2026-11-30T09:15:00+00:00"
    assert client.get(f"/api/v1/scans/{scan_id}").json()["last_run_at"] == expected
    assert client.patch(f"/api/v1/scans/{scan_id}", json={"nights": 2}).json()["last_run_at"] == expected
    assert client.post(f"/api/v1/scans/{scan_id}/pause").json()["last_run_at"] == expected
    assert client.post(f"/api/v1/scans/{scan_id}/resume").json()["last_run_at"] == expected


def test_create_scan_accepts_site_preferences(auth_client):
    client, _ = auth_client
    prefs = {"shade": "must", "water": "nice"}
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS, "site_preferences": prefs})
    assert resp.status_code == 201
    assert resp.json()["site_preferences"] == prefs


def test_create_scan_defaults_site_preferences_to_null(auth_client):
    client, _ = auth_client
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS})
    assert resp.json()["site_preferences"] is None


@pytest.mark.parametrize("prefs", [{"hot_tub": "must"}, {"shade": "maybe"}])
def test_create_scan_rejects_invalid_site_preferences(auth_client, prefs):
    client, _ = auth_client
    resp = client.post("/api/v1/scans", json={"search_windows": WINDOWS, "site_preferences": prefs})
    assert resp.status_code == 422


def test_update_scan_changes_site_preferences(auth_client):
    client, info = auth_client
    scan_id = _make_scan(info["id"])
    resp = client.patch(f"/api/v1/scans/{scan_id}", json={"site_preferences": {"pets": "must"}})
    assert resp.status_code == 200
    assert resp.json()["site_preferences"] == {"pets": "must"}
