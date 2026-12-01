from unittest.mock import MagicMock

import playwright_service.browser as browser


def test_add_all_loops_and_aggregates(mocker):
    mocker.patch.object(browser, "_add_single", side_effect=[
        {"success": True, "error": None},
        {"success": False, "error": "boom"},
    ])
    page = MagicMock()
    sites = [
        {"booking_url": "u1", "check_in": "07-11-2026", "check_out": "07-13-2026"},
        {"booking_url": "u2", "check_in": "07-11-2026", "check_out": "07-13-2026"},
    ]
    results = browser._add_all(page, sites)
    assert results == [
        {"success": True, "error": None},
        {"success": False, "error": "boom"},
    ]


def test_add_all_continues_after_exception(mocker):
    mocker.patch.object(browser, "_add_single", side_effect=[
        RuntimeError("nav failed"),
        {"success": True, "error": None},
    ])
    page = MagicMock()
    sites = [
        {"booking_url": "u1", "check_in": "07-11-2026", "check_out": "07-13-2026"},
        {"booking_url": "u2", "check_in": "07-11-2026", "check_out": "07-13-2026"},
    ]
    results = browser._add_all(page, sites)
    assert results[0]["success"] is False and "nav failed" in results[0]["error"]
    assert results[1]["success"] is True


def test_service_shutdown_releases_the_browser(mocker):
    """Without this the container cannot be stopped by Docker."""
    from fastapi.testclient import TestClient
    import playwright_service.main as main
    shutdown = mocker.patch.object(main, "shutdown_browser")
    with TestClient(main.app):
        pass
    shutdown.assert_called_once()


def test_batch_endpoint(mocker):
    from fastapi.testclient import TestClient
    import playwright_service.main as main
    mocker.patch.object(main, "add_to_cart_batch", return_value=[{"success": True, "error": None}])
    client = TestClient(main.app)
    resp = client.post("/add-to-cart-batch", json={
        "email": "u@e.com", "password": "pw",
        "sites": [{"booking_url": "u1", "check_in": "07-11-2026", "check_out": "07-13-2026"}],
    })
    assert resp.status_code == 200
    assert resp.json() == {"results": [{"success": True, "error": None, "duration_ms": None,
                                        "login_detail": None, "login_status": None}]}


# --------------------------------------------------------------------------
# login_detail survives the trip to the app. FastAPI response models drop
# undeclared fields, so this is tested through the HTTP layer.
# --------------------------------------------------------------------------

def _challenge():
    from playwright_service.login_outcome import LoginFailed
    return LoginFailed("challenge_required", status=400,
                       server_error="additional challenge required")


def _sites(n):
    return [{"booking_url": f"u{i}", "check_in": "07-11-2026", "check_out": "07-13-2026"}
            for i in range(n)]


def test_a_batch_login_failure_tags_every_site_with_the_detail(mocker):
    mocker.patch.object(browser, "run_in_browser_thread", side_effect=_challenge())
    results = browser.add_to_cart_batch("u@e.com", "pw", _sites(2))
    assert len(results) == 2
    for r in results:
        assert r["success"] is False
        assert r["login_detail"] == "challenge_required"
        assert r["login_status"] == 400
        assert "log in" in r["error"].lower()


def test_a_single_add_login_failure_carries_the_detail(mocker):
    mocker.patch.object(browser, "run_in_browser_thread", side_effect=_challenge())
    r = browser.add_to_cart("u1", "u@e.com", "pw", "07-11-2026", "07-13-2026")
    assert r["login_detail"] == "challenge_required"
    assert r["login_status"] == 400


def test_non_login_errors_carry_no_login_detail(mocker):
    mocker.patch.object(browser, "run_in_browser_thread", side_effect=RuntimeError("no display"))
    (r,) = browser.add_to_cart_batch("u@e.com", "pw", _sites(1))
    assert "login_detail" not in r


def test_batch_endpoint_passes_login_detail_through(mocker):
    from fastapi.testclient import TestClient
    import playwright_service.main as main
    mocker.patch.object(main, "add_to_cart_batch", return_value=[{
        "success": False, "error": "Log in to Recreation.gov failed: challenge_required (HTTP 400)",
        "login_detail": "challenge_required", "login_status": 400,
    }])
    resp = TestClient(main.app).post("/add-to-cart-batch", json={
        "email": "u@e.com", "password": "pw", "sites": _sites(1)})
    (r,) = resp.json()["results"]
    assert r["login_detail"] == "challenge_required"
    assert r["login_status"] == 400


def test_single_endpoint_passes_login_detail_through(mocker):
    from fastapi.testclient import TestClient
    import playwright_service.main as main
    mocker.patch.object(main, "add_to_cart", return_value={
        "success": False, "error": "x", "login_detail": "no_auth_request", "login_status": None,
    })
    resp = TestClient(main.app).post("/add-to-cart", json={
        "booking_url": "u1", "email": "u@e.com", "password": "pw",
        "check_in": "07-11-2026", "check_out": "07-13-2026"})
    assert resp.json()["login_detail"] == "no_auth_request"


def test_sidecar_logs_use_the_logfmt_friendly_format():
    import playwright_service.main  # noqa: F401  configures logging on import
    from playwright_service.login_outcome import LOG_FORMAT
    assert playwright_service.main.LOG_FORMAT == LOG_FORMAT


def test_startup_logs_whether_debug_capture_is_possible(mocker, caplog):
    """A silently unwritable debug dir would make every artifact vanish."""
    from fastapi.testclient import TestClient
    import playwright_service.main as main
    mocker.patch.object(main, "shutdown_browser")
    caplog.set_level("INFO")
    with TestClient(main.app):
        pass
    assert any("event=debug_artifacts" in r.getMessage() for r in caplog.records)
