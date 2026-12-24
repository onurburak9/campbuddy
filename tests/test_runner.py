import pytest
from datetime import datetime, date, timedelta, timezone
from unittest.mock import MagicMock
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from db.models import Base, User, Scan, ScanRun, ScanResult
from core.runner import run_scan


@pytest.fixture
def factory():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    return sessionmaker(bind=engine)


@pytest.fixture
def settings():
    s = MagicMock()
    s.encryption_key = "dGVzdGtleXRlc3RrZXl0ZXN0a2V5dGVzdGtleXQ="
    s.playwright_service_url = "http://playwright:8001"
    s.cart_add_max_sites = 5
    return s


FUTURE_START = (date.today() + timedelta(days=30)).isoformat()
FUTURE_END = (date.today() + timedelta(days=33)).isoformat()


@pytest.fixture
def scan_id(factory):
    with factory() as db:
        user = User(
            email="test@example.com",
            recreationgov_email="rg@example.com",
            recreationgov_password="encrypted_placeholder",
        )
        db.add(user)
        db.flush()
        scan = Scan(
            user_id=user.id,
            search_windows=[{"start_date": FUTURE_START, "end_date": FUTURE_END}],
            rec_area_ids=[1076],
            nights=3,
            polling_interval=300,
            notify_via_email=True,
            notify_via_telegram=False,
            notify_on_new_only=True,
            status="active",
        )
        db.add(scan)
        db.commit()
        return scan.id


def make_site(campsite_id="10357088", check_in=date(2026, 7, 3)):
    site = MagicMock()
    site.campsite_id = campsite_id
    site.facility_name = "Union West"
    site.campsite_site_name = "1"
    site.campsite_type = "STANDARD NONELECTRIC"
    site.booking_date = datetime.combine(check_in, datetime.min.time())
    site.booking_end_date = datetime.combine(date(2026, 7, 6), datetime.min.time())
    site.booking_url = f"https://www.recreation.gov/camping/campsites/{campsite_id}"
    site.booking_nights = 3
    site.facility_id = 232447
    site.recreation_area_id = 2991
    site.recreation_area = "Yosemite National Park"
    return site


def test_run_writes_scan_run_on_no_results(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability", return_value=[])
    run_scan(scan_id, factory, settings)
    with factory() as db:
        run = db.query(ScanRun).filter(ScanRun.scan_id == scan_id).first()
        assert run.outcome == "no_results"
        assert run.sites_found == 0
        assert run.finished_at is not None


def test_run_writes_scan_run_on_error(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability", side_effect=RuntimeError("boom"))
    run_scan(scan_id, factory, settings)
    with factory() as db:
        run = db.query(ScanRun).filter(ScanRun.scan_id == scan_id).first()
        assert run.outcome == "error"
        assert "boom" in run.error_message


def test_run_saves_result_and_marks_cart_when_autobook_on(factory, scan_id, settings, mocker):
    with factory() as db:
        db.query(Scan).filter(Scan.id == scan_id).update({"auto_book": True})
        db.commit()
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    mocker.patch("core.runner.sidecar_healthy", return_value=True)
    mocker.patch("core.runner.attempt_cart_add_batch", return_value=[{"success": True, "error": None}])
    mocker.patch("core.runner.decrypt_password", return_value="plaintext")
    mock_notify_available = mocker.patch("core.runner.notify_available")
    mocker.patch("core.runner.notify_cart_results")
    run_scan(scan_id, factory, settings)
    with factory() as db:
        result = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).first()
        assert result.cart_added is True
        assert result.notified is True
    mock_notify_available.assert_called_once()


def test_run_passes_recreation_area_to_notification_payload(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    mock_notify_available = mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)
    payloads = mock_notify_available.call_args.args[1]
    assert payloads[0].recreation_area == "Yosemite National Park"


def test_dedup_skips_same_site_same_date(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    mock_notify_available = mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)
    run_scan(scan_id, factory, settings)
    assert mock_notify_available.call_count == 1  # second run: dedup, no new items, no email


def test_run_skips_deleted_scan(factory, scan_id, settings, mocker):
    with factory() as db:
        db.query(Scan).filter(Scan.id == scan_id).update(
            {"deleted_at": datetime.now(timezone.utc)}
        )
        db.commit()
    mock_avail = mocker.patch("core.runner.check_availability")
    run_scan(scan_id, factory, settings)
    mock_avail.assert_not_called()
    with factory() as db:
        assert db.query(ScanRun).filter(ScanRun.scan_id == scan_id).count() == 0


def test_dedup_notifies_same_site_different_date(factory, scan_id, settings, mocker):
    site_a = make_site(check_in=date(2026, 7, 3))
    site_b = make_site(check_in=date(2026, 7, 10))
    mocker.patch("core.runner.check_availability", side_effect=[[site_a], [site_b]])
    mock_notify_available = mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)
    run_scan(scan_id, factory, settings)
    assert mock_notify_available.call_count == 2  # once per run, each with 1 payload
    second_call_payloads = mock_notify_available.call_args_list[1].args[1]
    assert len(second_call_payloads) == 1


def test_mixed_cart_add_results_recorded_and_reported(factory, scan_id, settings, mocker):
    site_a = make_site(campsite_id="111")
    site_b = make_site(campsite_id="222")
    site_c = make_site(campsite_id="333")
    with factory() as db:
        db.query(Scan).filter(Scan.id == scan_id).update({"auto_book": True})
        db.commit()
    mocker.patch("core.runner.check_availability", return_value=[site_a, site_b, site_c])
    mocker.patch("core.runner.notify_available")
    mocker.patch("core.runner.sidecar_healthy", return_value=True)
    mocker.patch("core.runner.decrypt_password", return_value="plaintext")
    mocker.patch(
        "core.runner.attempt_cart_add_batch",
        return_value=[
            {"success": True, "error": None},
            {"success": False, "error": "boom"},
            {"success": True, "error": None},
        ],
    )
    mock_cart_results = mocker.patch("core.runner.notify_cart_results")
    run_scan(scan_id, factory, settings)
    with factory() as db:
        results = {
            r.campsite_id: r
            for r in db.query(ScanResult).filter(ScanResult.scan_id == scan_id).all()
        }
        assert results["111"].cart_added is True
        assert results["222"].cart_added is False
        assert results["333"].cart_added is True
    mock_cart_results.assert_called_once()
    cart_payloads = mock_cart_results.call_args[0][1]
    assert sorted(p.cart_added for p in cart_payloads) == [False, True, True]


def test_available_send_marks_all_results_notified(factory, scan_id, settings, mocker):
    site_a = make_site(campsite_id="111")
    site_b = make_site(campsite_id="222")
    mocker.patch("core.runner.check_availability", return_value=[site_a, site_b])
    mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)
    with factory() as db:
        results = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).all()
        assert len(results) == 2
        assert all(r.notified for r in results)
        assert all(r.notified_at is not None for r in results)


def test_re_find_updates_last_seen_at(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)
    with factory() as db:
        first = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one()
        first_seen = first.first_seen_at
        seen_after_run1 = first.last_seen_at
    run_scan(scan_id, factory, settings)
    with factory() as db:
        rows = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).all()
        assert len(rows) == 1  # dedup: still one row
        r = rows[0]
        assert r.first_seen_at == first_seen  # unchanged
        assert r.last_seen_at > seen_after_run1  # bumped on re-find
        assert r.is_available is True


def test_dropout_flips_is_available_false(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability", side_effect=[[make_site()], []])
    mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)  # site present
    run_scan(scan_id, factory, settings)  # site gone (empty results)
    with factory() as db:
        r = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one()
        assert r.is_available is False


def test_reappearance_flips_is_available_true(factory, scan_id, settings, mocker):
    mocker.patch(
        "core.runner.check_availability",
        side_effect=[[make_site()], [], [make_site()]],
    )
    mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)  # present
    run_scan(scan_id, factory, settings)  # gone
    with factory() as db:
        assert db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one().is_available is False
    run_scan(scan_id, factory, settings)  # back
    with factory() as db:
        r = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one()
        assert r.is_available is True


def test_continuously_available_site_is_not_renotified(factory, scan_id, settings, mocker):
    mocker.patch(
        "core.runner.check_availability",
        side_effect=[[make_site()], [make_site()], [make_site()]],
    )
    mock_notify_available = mocker.patch("core.runner.notify_available")
    for _ in range(3):
        run_scan(scan_id, factory, settings)
    assert mock_notify_available.call_count == 1


def test_site_returning_after_absence_is_renotified(factory, scan_id, settings, mocker):
    mocker.patch(
        "core.runner.check_availability",
        side_effect=[[make_site()], [], [make_site()]],
    )
    mock_notify_available = mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)  # new
    with factory() as db:
        before = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one()
        first_seen, first_notified_at = before.first_seen_at, before.notified_at
        first_run_id = before.scan_run_id
    run_scan(scan_id, factory, settings)  # gone
    run_scan(scan_id, factory, settings)  # back
    assert mock_notify_available.call_count == 2
    payloads = mock_notify_available.call_args_list[1].args[1]
    assert [p.site_name for p in payloads] == ["1"]
    with factory() as db:
        r = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one()
        assert r.first_seen_at == first_seen
        assert r.scan_run_id == first_run_id
        assert r.is_available is True
        assert r.notified is True
        assert r.notified_at > first_notified_at


def test_returning_site_notified_flag_stays_false_when_send_fails(
    factory, scan_id, settings, mocker
):
    mocker.patch(
        "core.runner.check_availability",
        side_effect=[[make_site()], [], [make_site()]],
    )
    mocker.patch(
        "core.runner.notify_available",
        side_effect=[True, RuntimeError("smtp down")],
    )
    run_scan(scan_id, factory, settings)
    run_scan(scan_id, factory, settings)
    run_scan(scan_id, factory, settings)
    with factory() as db:
        r = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one()
        assert r.notified is False
        assert r.notified_at is None


def test_returning_site_clears_stale_cart_state(factory, scan_id, settings, mocker):
    mocker.patch(
        "core.runner.check_availability",
        side_effect=[[make_site()], [], [make_site()]],
    )
    mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)
    with factory() as db:
        db.query(ScanResult).filter(ScanResult.scan_id == scan_id).update({
            "cart_added": True,
            "cart_added_at": datetime.now(timezone.utc),
            "cart_error": "old",
        })
        db.commit()
    run_scan(scan_id, factory, settings)  # gone — the old hold is dead
    run_scan(scan_id, factory, settings)  # back, auto_book off: no new cart-add
    with factory() as db:
        r = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one()
        assert r.cart_added is False
        assert r.cart_added_at is None
        assert r.cart_error is None


def test_returning_site_repeated_within_one_run_notifies_once(
    factory, scan_id, settings, mocker
):
    mocker.patch(
        "core.runner.check_availability",
        side_effect=[[make_site()], [], [make_site(), make_site()]],
    )
    mock_notify_available = mocker.patch("core.runner.notify_available")
    for _ in range(3):
        run_scan(scan_id, factory, settings)
    assert len(mock_notify_available.call_args_list[1].args[1]) == 1


def test_returning_site_is_cart_added_when_autobook_on(factory, scan_id, settings, mocker):
    _enable_autobook(factory, scan_id)
    mocker.patch(
        "core.runner.check_availability",
        side_effect=[[make_site()], [], [make_site()]],
    )
    mocker.patch("core.runner.sidecar_healthy", return_value=True)
    mocker.patch("core.runner.decrypt_password", return_value="plaintext")
    mock_cart = mocker.patch(
        "core.runner.attempt_cart_add_batch",
        return_value=[{"success": True, "error": None}],
    )
    mocker.patch("core.runner.notify_available")
    mocker.patch("core.runner.notify_cart_results")
    for _ in range(3):
        run_scan(scan_id, factory, settings)
    assert mock_cart.call_count == 2
    with factory() as db:
        r = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one()
        assert r.cart_added is True


def test_notify_on_new_only_off_notifies_every_run(factory, scan_id, settings, mocker):
    with factory() as db:
        db.query(Scan).filter(Scan.id == scan_id).update({"notify_on_new_only": False})
        db.commit()
    mocker.patch(
        "core.runner.check_availability",
        side_effect=[[make_site()], [make_site()]],
    )
    mock_notify_available = mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)
    run_scan(scan_id, factory, settings)
    assert mock_notify_available.call_count == 2
    with factory() as db:
        assert db.query(ScanResult).filter(ScanResult.scan_id == scan_id).count() == 2


def test_each_notify_decision_is_logged(factory, scan_id, settings, mocker, caplog):
    caplog.set_level("INFO", logger="core.runner")
    mocker.patch(
        "core.runner.check_availability",
        side_effect=[[make_site()], [make_site()], [], [make_site()]],
    )
    mocker.patch("core.runner.notify_available")
    for _ in range(4):
        run_scan(scan_id, factory, settings)
    messages = [r.getMessage() for r in caplog.records if r.levelname == "INFO"]
    assert sum("is new — notifying" in m for m in messages) == 1
    assert sum("continuously available — skipping" in m for m in messages) == 1
    assert sum("returned after absence — re-notifying" in m for m in messages) == 1


def test_new_row_stamps_last_seen_and_available(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)
    with factory() as db:
        r = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one()
        assert r.last_seen_at is not None
        assert r.last_seen_at >= r.first_seen_at
        assert r.is_available is True


def test_available_email_sent_before_cartadd(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    order = []
    mocker.patch("core.runner.notify_available", side_effect=lambda *a, **k: order.append("available"))
    mocker.patch("core.runner.sidecar_healthy", return_value=True)
    mocker.patch("core.runner.decrypt_password", return_value="plaintext")
    mocker.patch("core.runner.attempt_cart_add_batch",
                 side_effect=lambda *a, **k: order.append("cartadd") or [{"success": True, "error": None}])
    mocker.patch("core.runner.notify_cart_results", side_effect=lambda *a, **k: order.append("cart_results"))
    # enable auto_book on the scan
    with factory() as db:
        from db.models import Scan
        db.query(Scan).filter(Scan.id == scan_id).update({"auto_book": True}); db.commit()
    run_scan(scan_id, factory, settings)
    assert order == ["available", "cartadd", "cart_results"]


def test_run_finalized_before_cartadd(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    mocker.patch("core.runner.notify_available")
    mocker.patch("core.runner.sidecar_healthy", return_value=True)
    # cart-add raises → run must already be finalized with sites_found=1
    mocker.patch("core.runner.attempt_cart_add_batch", side_effect=RuntimeError("sidecar died"))
    with factory() as db:
        from db.models import Scan
        db.query(Scan).filter(Scan.id == scan_id).update({"auto_book": True}); db.commit()
    run_scan(scan_id, factory, settings)
    with factory() as db:
        run = db.query(ScanRun).filter(ScanRun.scan_id == scan_id).first()
        assert run.outcome == "success"
        assert run.sites_found == 1
        assert run.finished_at is not None


def test_no_cartadd_when_autobook_off(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    mocker.patch("core.runner.notify_available")
    batch = mocker.patch("core.runner.attempt_cart_add_batch")
    cart_results = mocker.patch("core.runner.notify_cart_results")
    run_scan(scan_id, factory, settings)  # scan_id fixture defaults auto_book False
    batch.assert_not_called()
    cart_results.assert_not_called()


def test_sidecar_unhealthy_notifies_unavailable_and_skips_cartadd(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    mocker.patch("core.runner.notify_available")
    mocker.patch("core.runner.sidecar_healthy", return_value=False)
    batch = mocker.patch("core.runner.attempt_cart_add_batch")
    cart_results = mocker.patch("core.runner.notify_cart_results")
    with factory() as db:
        db.query(Scan).filter(Scan.id == scan_id).update({"auto_book": True}); db.commit()
    run_scan(scan_id, factory, settings)
    batch.assert_not_called()
    cart_results.assert_called_once()
    assert cart_results.call_args.kwargs["sidecar_available"] is False


def _enable_autobook(factory, scan_id):
    with factory() as db:
        db.query(Scan).filter(Scan.id == scan_id).update({"auto_book": True})
        db.commit()


def _many_sites(n):
    return [make_site(campsite_id=str(1000 + i)) for i in range(n)]


def test_cart_add_is_capped_at_the_configured_maximum(factory, scan_id, settings, mocker):
    """Acorn alone returns 69 free sites; each add places a real 15-minute hold."""
    settings.cart_add_max_sites = 3
    _enable_autobook(factory, scan_id)
    mocker.patch("core.runner.check_availability", return_value=_many_sites(12))
    mocker.patch("core.runner.sidecar_healthy", return_value=True)
    mocker.patch("core.runner.decrypt_password", return_value="plaintext")
    mocker.patch("core.runner.notify_available")
    mocker.patch("core.runner.notify_cart_results")
    batch = mocker.patch("core.runner.attempt_cart_add_batch",
                         return_value=[{"success": True, "error": None}] * 3)
    run_scan(scan_id, factory, settings)
    assert len(batch.call_args.args[0]) == 3


def test_sites_beyond_the_cap_are_not_marked_as_carted(factory, scan_id, settings, mocker):
    settings.cart_add_max_sites = 3
    _enable_autobook(factory, scan_id)
    mocker.patch("core.runner.check_availability", return_value=_many_sites(12))
    mocker.patch("core.runner.sidecar_healthy", return_value=True)
    mocker.patch("core.runner.decrypt_password", return_value="plaintext")
    mocker.patch("core.runner.notify_available")
    mocker.patch("core.runner.notify_cart_results")
    mocker.patch("core.runner.attempt_cart_add_batch",
                 return_value=[{"success": True, "error": None}] * 3)
    run_scan(scan_id, factory, settings)
    with factory() as db:
        rows = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).all()
        assert sum(1 for r in rows if r.cart_added) == 3
        assert len(rows) == 12


def test_every_found_site_is_still_notified_when_cart_add_is_capped(factory, scan_id, settings, mocker):
    settings.cart_add_max_sites = 3
    _enable_autobook(factory, scan_id)
    mocker.patch("core.runner.check_availability", return_value=_many_sites(12))
    mocker.patch("core.runner.sidecar_healthy", return_value=True)
    mocker.patch("core.runner.decrypt_password", return_value="plaintext")
    mocker.patch("core.runner.notify_available")
    mocker.patch("core.runner.attempt_cart_add_batch",
                 return_value=[{"success": True, "error": None}] * 3)
    cart_results = mocker.patch("core.runner.notify_cart_results")
    run_scan(scan_id, factory, settings)
    assert len(cart_results.call_args.args[1]) == 12


def _autobook_run(factory, scan_id, settings, mocker, sites, results, healthy=True):
    _enable_autobook(factory, scan_id)
    mocker.patch("core.runner.check_availability", return_value=sites)
    mocker.patch("core.runner.sidecar_healthy", return_value=healthy)
    mocker.patch("core.runner.decrypt_password", return_value="plaintext")
    mocker.patch("core.runner.notify_available")
    mocker.patch("core.runner.notify_cart_results")
    mocker.patch("core.runner.attempt_cart_add_batch", return_value=results)
    run_scan(scan_id, factory, settings)


DISABLED = {"success": False, "error": "Add to Cart is disabled for these dates"}


def test_cart_failure_reason_is_persisted(factory, scan_id, settings, mocker):
    """cart_added=False alone can't distinguish failure from never-attempted."""
    _autobook_run(factory, scan_id, settings, mocker, [make_site()], [DISABLED])
    with factory() as db:
        row = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).first()
        assert row.cart_added is False
        assert "disabled" in row.cart_error


def test_cart_success_records_no_error(factory, scan_id, settings, mocker):
    _autobook_run(factory, scan_id, settings, mocker, [make_site()],
                  [{"success": True, "error": None}])
    with factory() as db:
        row = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).first()
        assert row.cart_added is True
        assert row.cart_error is None


def test_cart_success_emits_a_structured_event(factory, scan_id, settings, mocker, caplog):
    caplog.set_level("INFO", logger="core.runner")
    _autobook_run(factory, scan_id, settings, mocker, [make_site()],
                  [{"success": True, "error": None, "duration_ms": 18004}])
    line = next(r.message for r in caplog.records if "event=cart_add" in r.message)
    assert "result=success" in line
    assert "duration_ms=18004" in line


def test_cart_failure_event_carries_a_reason_code(factory, scan_id, settings, mocker, caplog):
    caplog.set_level("INFO", logger="core.runner")
    _autobook_run(factory, scan_id, settings, mocker, [make_site()], [DISABLED])
    line = next(r.message for r in caplog.records if "event=cart_add" in r.message)
    assert "result=failure" in line
    assert "reason=button_disabled" in line


def test_cart_event_is_a_single_line(factory, scan_id, settings, mocker, caplog):
    """A multi-line Playwright error would split into several Loki entries."""
    caplog.set_level("INFO", logger="core.runner")
    multiline = {"success": False, "error": "Timeout 45000ms exceeded.\nwaiting for locator"}
    _autobook_run(factory, scan_id, settings, mocker, [make_site()], [multiline])
    line = next(r.message for r in caplog.records if "event=cart_add" in r.message)
    assert "\n" not in line


def test_sites_over_the_cap_are_logged_as_skipped(factory, scan_id, settings, mocker, caplog):
    caplog.set_level("INFO", logger="core.runner")
    settings.cart_add_max_sites = 2
    _autobook_run(factory, scan_id, settings, mocker, _many_sites(7),
                  [{"success": True, "error": None}] * 2)
    line = next(r.message for r in caplog.records
                if "event=cart_add" in r.message and "result=skipped" in r.message)
    assert "reason=over_cap" in line
    assert "found=7" in line


def test_missing_recreationgov_credentials_are_logged_as_skipped(
    factory, scan_id, settings, mocker, caplog
):
    """auto_book on without stored credentials used to return in silence, which
    looks identical to 'nothing was available'."""
    caplog.set_level("INFO", logger="core.runner")
    with factory() as db:
        db.query(User).update({"recreationgov_email": None, "recreationgov_password": None})
        db.commit()
    _autobook_run(factory, scan_id, settings, mocker, [make_site()], [])
    line = next(r.message for r in caplog.records
                if "event=cart_add" in r.message and "result=skipped" in r.message)
    assert "reason=no_credentials" in line


def test_no_cart_add_attempted_without_credentials(factory, scan_id, settings, mocker):
    _enable_autobook(factory, scan_id)
    with factory() as db:
        db.query(User).update({"recreationgov_email": None, "recreationgov_password": None})
        db.commit()
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    mocker.patch("core.runner.sidecar_healthy", return_value=True)
    mocker.patch("core.runner.notify_available")
    batch = mocker.patch("core.runner.attempt_cart_add_batch")
    run_scan(scan_id, factory, settings)
    batch.assert_not_called()


def test_autobook_off_stays_quiet(factory, scan_id, settings, mocker, caplog):
    """Not an anomaly — must not add noise to the cart_add stream."""
    caplog.set_level("INFO", logger="core.runner")
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)  # fixture defaults auto_book False
    assert not any("event=cart_add" in r.message for r in caplog.records)


def test_unhealthy_sidecar_is_logged_as_skipped(factory, scan_id, settings, mocker, caplog):
    caplog.set_level("INFO", logger="core.runner")
    _autobook_run(factory, scan_id, settings, mocker, [make_site()], [], healthy=False)
    line = next(r.message for r in caplog.records
                if "event=cart_add" in r.message and "result=skipped" in r.message)
    assert "reason=sidecar_unavailable" in line


def test_notified_only_set_on_available_success(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    mocker.patch("core.runner.notify_available", side_effect=RuntimeError("smtp down"))
    run_scan(scan_id, factory, settings)
    with factory() as db:
        r = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).first()
        assert r is not None and r.notified is False


# Issue #95: an alert that reached no channel must not be stamped notified, and
# the next run that still sees the site sends it again, without carting it again.

def _real_alert_settings(settings):
    # The alert is rendered and sent for real, so these must be real values.
    settings.smtp_host = "smtp.example.com"
    settings.smtp_port = 587
    settings.smtp_user = "from@example.com"
    settings.smtp_password = "pass"
    settings.smtp_from = "CampBuddy <from@example.com>"
    settings.app_base_url = "https://cb.example.com"
    settings.telegram_bot_token = "bot123:token"
    return settings


def test_failed_alert_leaves_row_unnotified(factory, scan_id, settings, mocker, caplog):
    _real_alert_settings(settings)
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    mocker.patch("core.notifier.smtplib.SMTP", side_effect=OSError("connection refused"))
    run_scan(scan_id, factory, settings)
    assert "Available email failed: connection refused" in caplog.text
    with factory() as db:
        r = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one()
        assert r.notified is False
        assert r.notified_at is None


def test_delivered_alert_marks_row_notified(factory, scan_id, settings, mocker):
    _real_alert_settings(settings)
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    smtp = mocker.patch("core.notifier.smtplib.SMTP")
    run_scan(scan_id, factory, settings)
    smtp.return_value.__enter__.return_value.sendmail.assert_called_once()
    with factory() as db:
        r = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one()
        assert r.notified is True
        assert r.notified_at is not None


def test_failed_alert_is_retried_next_run_then_skipped(factory, scan_id, settings, mocker):
    _real_alert_settings(settings)
    mocker.patch(
        "core.runner.check_availability",
        side_effect=[[make_site()], [make_site()], [make_site()]],
    )
    smtp = mocker.patch(
        "core.notifier.smtplib.SMTP",
        side_effect=[OSError("connection refused"), MagicMock()],
    )
    run_scan(scan_id, factory, settings)  # alert fails
    run_scan(scan_id, factory, settings)  # still available: retried, delivered
    with factory() as db:
        r = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one()
        assert r.notified is True
        assert r.notified_at is not None
    run_scan(scan_id, factory, settings)  # notified and still available: skipped
    assert smtp.call_count == 2
    with factory() as db:
        assert db.query(ScanResult).filter(ScanResult.scan_id == scan_id).count() == 1


def _autobook_mocks(mocker):
    mocker.patch("core.runner.sidecar_healthy", return_value=True)
    mocker.patch("core.runner.decrypt_password", return_value="plaintext")
    cart = mocker.patch(
        "core.runner.attempt_cart_add_batch",
        side_effect=lambda sites, *a, **k: [{"success": True, "error": None}] * len(sites),
    )
    return cart, mocker.patch("core.runner.notify_cart_results")


def test_retried_alert_is_not_carted_again(factory, scan_id, settings, mocker):
    _enable_autobook(factory, scan_id)
    site_a, site_b = make_site(campsite_id="A"), make_site(campsite_id="B")
    mocker.patch("core.runner.check_availability", side_effect=[[site_a], [site_a, site_b]])
    notify = mocker.patch("core.runner.notify_available", side_effect=[False, True])
    cart, cart_results = _autobook_mocks(mocker)
    run_scan(scan_id, factory, settings)  # A is new: alert fails, A is carted
    run_scan(scan_id, factory, settings)  # A retried, B new: only B is carted
    alerted = notify.call_args_list[1].args[1]
    assert sorted(p.booking_url for p in alerted) == [site_a.booking_url, site_b.booking_url]
    assert cart.call_count == 2
    assert [s["booking_url"] for s in cart.call_args_list[1].args[0]] == [site_b.booking_url]
    assert [p.booking_url for p in cart_results.call_args_list[1].args[1]] == [site_b.booking_url]
    with factory() as db:
        rows = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).all()
        assert all(r.notified for r in rows)


def test_retry_only_run_skips_the_cart_phase(factory, scan_id, settings, mocker, caplog):
    caplog.set_level("INFO", logger="core.runner")
    _enable_autobook(factory, scan_id)
    mocker.patch("core.runner.check_availability", side_effect=[[make_site()], [make_site()]])
    notify = mocker.patch("core.runner.notify_available", side_effect=[False, True])
    cart, cart_results = _autobook_mocks(mocker)
    run_scan(scan_id, factory, settings)
    run_scan(scan_id, factory, settings)
    assert notify.call_count == 2
    assert cart.call_count == 1
    assert cart_results.call_count == 1
    assert sum("event=cart_add" in r.getMessage() for r in caplog.records) == 1


def test_unnotified_site_that_went_away_is_not_retried(factory, scan_id, settings, mocker):
    mocker.patch(
        "core.runner.check_availability",
        side_effect=[[make_site()], [], [make_site()]],
    )
    notify = mocker.patch("core.runner.notify_available", side_effect=[False, True])
    run_scan(scan_id, factory, settings)  # alert fails
    run_scan(scan_id, factory, settings)  # gone: nothing to retry
    assert notify.call_count == 1
    run_scan(scan_id, factory, settings)  # back: alerted as a returning site
    assert notify.call_count == 2
    with factory() as db:
        assert db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one().notified is True


def test_new_site_repeated_within_one_run_is_alerted_and_carted_once(
    factory, scan_id, settings, mocker
):
    _enable_autobook(factory, scan_id)
    mocker.patch("core.runner.check_availability", return_value=[make_site(), make_site()])
    notify = mocker.patch("core.runner.notify_available", return_value=True)
    cart, _ = _autobook_mocks(mocker)
    run_scan(scan_id, factory, settings)
    assert len(notify.call_args.args[1]) == 1
    assert len(cart.call_args.args[0]) == 1


def test_retry_decision_is_logged(factory, scan_id, settings, mocker, caplog):
    caplog.set_level("INFO", logger="core.runner")
    mocker.patch("core.runner.check_availability", side_effect=[[make_site()], [make_site()]])
    mocker.patch("core.runner.notify_available", side_effect=[False, True])
    run_scan(scan_id, factory, settings)
    run_scan(scan_id, factory, settings)
    messages = [r.getMessage() for r in caplog.records]
    assert sum("alert never delivered — retrying" in m for m in messages) == 1
    assert sum("will retry next run" in m for m in messages) == 1


def test_run_persists_facility_and_area_identifiers(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability", return_value=[make_site()])
    mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)
    with factory() as db:
        r = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).one()
        assert r.facility_id == "232447"
        assert r.recreation_area_id == "2991"
        assert r.recreation_area == "Yosemite National Park"


PAST_WINDOW = [{
    "start_date": (date.today() - timedelta(days=10)).isoformat(),
    "end_date": (date.today() - timedelta(days=5)).isoformat(),
}]


def test_run_stops_scan_and_notifies_when_all_windows_expired(factory, scan_id, settings, mocker):
    with factory() as db:
        db.query(Scan).filter(Scan.id == scan_id).update({"search_windows": PAST_WINDOW})
        db.commit()
    mock_avail = mocker.patch("core.runner.check_availability")
    mock_notify_stopped = mocker.patch("core.runner.notify_scan_stopped")

    run_scan(scan_id, factory, settings)

    mock_avail.assert_not_called()
    mock_notify_stopped.assert_called_once()
    with factory() as db:
        scan = db.query(Scan).filter(Scan.id == scan_id).first()
        assert scan.status == "completed"
        run = db.query(ScanRun).filter(ScanRun.scan_id == scan_id).first()
        assert run.outcome == "no_results"
        assert run.sites_found == 0
        assert run.finished_at is not None


def test_run_continues_when_at_least_one_window_still_active(factory, scan_id, settings, mocker):
    future_window = {
        "start_date": (date.today() + timedelta(days=30)).isoformat(),
        "end_date": (date.today() + timedelta(days=33)).isoformat(),
    }
    with factory() as db:
        db.query(Scan).filter(Scan.id == scan_id).update(
            {"search_windows": PAST_WINDOW + [future_window]}
        )
        db.commit()
    mock_avail = mocker.patch("core.runner.check_availability", return_value=[])
    mock_notify_stopped = mocker.patch("core.runner.notify_scan_stopped")

    run_scan(scan_id, factory, settings)

    mock_avail.assert_called_once()
    mock_notify_stopped.assert_not_called()
    with factory() as db:
        scan = db.query(Scan).filter(Scan.id == scan_id).first()
        assert scan.status == "active"


CHALLENGE = {
    "success": False,
    "error": "Log in to Recreation.gov failed: challenge_required (HTTP 400: additional challenge required)",
    "login_detail": "challenge_required",
    "login_status": 400,
}


def test_cart_failure_event_carries_the_login_detail(factory, scan_id, settings, mocker, caplog):
    caplog.set_level("INFO", logger="core.runner")
    _autobook_run(factory, scan_id, settings, mocker, [make_site()], [CHALLENGE])
    line = next(r.message for r in caplog.records if "event=cart_add" in r.message)
    assert "reason=login_failed" in line
    assert "login_detail=challenge_required" in line
    assert "login_status=400" in line


def test_the_sign_in_cause_is_persisted_with_the_result(factory, scan_id, settings, mocker):
    _autobook_run(factory, scan_id, settings, mocker, [make_site()], [CHALLENGE])
    with factory() as db:
        row = db.query(ScanResult).filter(ScanResult.scan_id == scan_id).first()
        assert "challenge_required" in row.cart_error
        assert "additional challenge required" in row.cart_error


def test_failures_without_a_login_detail_omit_the_field(factory, scan_id, settings, mocker, caplog):
    caplog.set_level("INFO", logger="core.runner")
    _autobook_run(factory, scan_id, settings, mocker, [make_site()], [DISABLED])
    line = next(r.message for r in caplog.records if "event=cart_add" in r.message)
    assert "login_detail" not in line


# --- site preferences (core.site_fit) -----------------------------------------

def _set_prefs(factory, scan_id, prefs):
    with factory() as db:
        db.query(Scan).filter(Scan.id == scan_id).update({"site_preferences": prefs})
        db.commit()


def _site_with(campsite_id, **attrs):
    site = make_site(campsite_id=campsite_id)
    site.campsite_attributes = [
        {"attribute_name": name, "attribute_value": value} for name, value in attrs.items()
    ]
    return site


def test_no_site_preferences_leaves_alerts_unchanged(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability",
                 return_value=[_site_with("1", Shade="Full")])
    notify = mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)
    payloads = notify.call_args.args[1]
    assert payloads[0].fit_reasons == []


def test_site_preferences_add_reasons_and_put_best_fit_first(factory, scan_id, settings, mocker):
    _set_prefs(factory, scan_id, {"shade": "must", "water": "nice", "level": "nice"})
    mocker.patch("core.runner.check_availability", return_value=[
        _site_with("sunny", Shade="No", **{"Proximity to Water": "Lakefront"}),
        _site_with("unknown"),
        _site_with("shady", Shade="Yes", **{"Proximity to Water": "N/A"}),
        _site_with("best", Shade="Yes", **{"Proximity to Water": "Riverfront", "Driveway Grade": "Slight"}),
    ])
    notify = mocker.patch("core.runner.notify_available")
    run_scan(scan_id, factory, settings)
    payloads = notify.call_args.args[1]
    assert [p.booking_url.rsplit("/", 1)[1] for p in payloads] == ["best", "shady", "unknown", "sunny"]
    assert payloads[0].fit_reasons == ["Has: shade, riverfront, nearly level driveway"]
    assert payloads[2].fit_reasons == []
    assert payloads[3].fit_reasons == ["Has: lakefront", "No: shade"]


def test_cart_cap_holds_the_best_fitting_sites(factory, scan_id, settings, mocker):
    settings.cart_add_max_sites = 1
    _enable_autobook(factory, scan_id)
    _set_prefs(factory, scan_id, {"pets": "must"})
    mocker.patch("core.runner.check_availability", return_value=[
        _site_with("nopets", **{"Pets Allowed": "No"}),
        _site_with("pets", **{"Pets Allowed": "Yes"}),
    ])
    mocker.patch("core.runner.sidecar_healthy", return_value=True)
    mocker.patch("core.runner.decrypt_password", return_value="plaintext")
    mocker.patch("core.runner.notify_available")
    mocker.patch("core.runner.notify_cart_results")
    batch = mocker.patch("core.runner.attempt_cart_add_batch",
                         return_value=[{"success": True, "error": None}])
    run_scan(scan_id, factory, settings)
    carted = batch.call_args.args[0]
    assert len(carted) == 1
    assert carted[0]["booking_url"].endswith("/pets")


# --- #152: a scan stuck on a setup problem pauses and tells its owner ---

def _runs(factory, scan_id):
    with factory() as db:
        return db.get(Scan, scan_id).status, db.query(ScanRun).filter(ScanRun.scan_id == scan_id).count()


def test_the_same_setup_error_three_runs_in_a_row_pauses_the_scan_and_emails_once(factory, scan_id, settings, mocker):
    from camply.exceptions import SearchError
    mocker.patch("core.runner.check_availability", side_effect=SearchError("No campgrounds found to search"))
    paused = mocker.patch("core.runner.notify_scan_paused")
    run_scan(scan_id, factory, settings)
    run_scan(scan_id, factory, settings)
    assert _runs(factory, scan_id) == ("active", 2)
    paused.assert_not_called()
    run_scan(scan_id, factory, settings)
    assert _runs(factory, scan_id)[0] == "paused"
    paused.assert_called_once()
    assert "can be booked" in paused.call_args.args[1]
    run_scan(scan_id, factory, settings)  # paused: nothing runs, nothing is sent
    assert _runs(factory, scan_id) == ("paused", 3)
    paused.assert_called_once()


def test_recreation_gov_outages_never_pause_a_scan(factory, scan_id, settings, mocker):
    mocker.patch("core.runner.check_availability",
                 side_effect=RuntimeError("Something went wrong in fetching data from the RecreationDotGov API."))
    paused = mocker.patch("core.runner.notify_scan_paused")
    for _ in range(4):
        run_scan(scan_id, factory, settings)
    assert _runs(factory, scan_id) == ("active", 4)
    paused.assert_not_called()


def test_a_good_run_between_setup_errors_starts_the_count_again(factory, scan_id, settings, mocker):
    from camply.exceptions import SearchError
    err = SearchError("No campgrounds found to search")
    mocker.patch("core.runner.check_availability", side_effect=[err, err, [], err, err])
    paused = mocker.patch("core.runner.notify_scan_paused")
    for _ in range(5):
        run_scan(scan_id, factory, settings)
    assert _runs(factory, scan_id) == ("active", 5)
    paused.assert_not_called()
