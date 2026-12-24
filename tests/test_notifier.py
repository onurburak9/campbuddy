from datetime import date
from email import message_from_string
from email.header import decode_header, make_header
from unittest.mock import MagicMock

import pytest

from core.alerts import AlertScan
from core.notifier import (
    NotificationPayload,
    notify_available,
    notify_cart_results,
    notify_scan_stopped,
    send_email_digest,
    send_feedback_email,
    send_password_reset_email,
    send_scan_stopped_email,
    send_telegram_available,
    send_telegram_digest,
)


def _decode_email_body(raw: str) -> str:
    msg = message_from_string(raw)
    if msg.is_multipart():
        msg = msg.get_payload()[0]  # text/plain comes first
    return msg.get_payload(decode=True).decode("utf-8")


def _decode_subject(raw_msg_string: str) -> str:
    msg = message_from_string(raw_msg_string)
    return str(make_header(decode_header(msg["Subject"])))


def make_settings(**overrides):
    s = MagicMock()
    s.smtp_host = "smtp.example.com"
    s.smtp_port = 587
    s.smtp_user = "from@example.com"
    s.smtp_password = "pass"
    s.smtp_from = "CampBuddy <from@example.com>"
    s.telegram_bot_token = "bot123:token"
    s.app_base_url = "https://cb.example.com"
    for k, v in overrides.items():
        setattr(s, k, v)
    return s


def test_password_reset_email_contains_reset_url(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    send_password_reset_email(
        "to@example.com", "https://app.example.com/reset-password?token=abc123", make_settings()
    )
    body = _decode_email_body(instance.sendmail.call_args[0][2])
    assert "https://app.example.com/reset-password?token=abc123" in body


def test_password_reset_email_sent_to_correct_recipient(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    send_password_reset_email(
        "to@example.com", "https://app.example.com/reset-password?token=abc123", make_settings()
    )
    from_addr, to_addr, _ = instance.sendmail.call_args[0]
    assert from_addr == "CampBuddy <from@example.com>"
    assert to_addr == "to@example.com"


def test_feedback_email_contains_page_and_message(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    send_feedback_email("owner@example.com", "/scans/12", "alice@example.com", "The resume button does nothing", make_settings())
    body = _decode_email_body(instance.sendmail.call_args[0][2])
    assert "/scans/12" in body
    assert "alice@example.com" in body
    assert "The resume button does nothing" in body


def test_feedback_email_sent_to_correct_recipient_and_subject(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    send_feedback_email("owner@example.com", "/scans/12", "alice@example.com", "Broken button", make_settings())
    from_addr, to_addr, raw = instance.sendmail.call_args[0]
    assert from_addr == "CampBuddy <from@example.com>"
    assert to_addr == "owner@example.com"
    assert "alice@example.com" in _decode_subject(raw)


# ---------------------------------------------------------------------------
# Digest helpers
# ---------------------------------------------------------------------------


DIGEST_SCAN = AlertScan(1, "Alaska trip", [(date(2026, 7, 1), date(2026, 7, 31))], 2)


def make_payload_at(
    facility="Chilkoot",
    site="23",
    check_in=date(2026, 7, 16),
    check_out=date(2026, 7, 18),
    cart_added=False,
    recreation_area=None,
):
    return NotificationPayload(
        facility_name=facility,
        site_name=site,
        campsite_type="STANDARD NONELECTRIC",
        booking_date=check_in,
        booking_end_date=check_out,
        booking_url=f"https://www.recreation.gov/camping/campsites/{site}",
        cart_added=cart_added,
        nights=2,
        recreation_area=recreation_area,
    )


def test_digest_email_subject_single_facility(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    payloads = [make_payload_at(site=str(i)) for i in range(21)]
    send_email_digest("to@example.com", payloads, make_settings(), DIGEST_SCAN)
    raw = instance.sendmail.call_args[0][2]
    assert _decode_subject(raw) == "21 sites available — Chilkoot [Jul 16-18]"


def test_digest_email_subject_includes_recreation_area(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    payloads = [make_payload_at(recreation_area="Chugach National Forest")]
    send_email_digest("to@example.com", payloads, make_settings(), DIGEST_SCAN)
    raw = instance.sendmail.call_args[0][2]
    assert "Chilkoot, Chugach National Forest" in _decode_subject(raw)


def test_digest_email_body_includes_recreation_area_per_group(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    payloads = [
        make_payload_at(facility="Chilkoot", site="10", recreation_area="Chugach National Forest"),
        make_payload_at(facility="Forks", site="99", recreation_area="Olympic National Park"),
    ]
    send_email_digest("to@example.com", payloads, make_settings(), DIGEST_SCAN)
    body = _decode_email_body(instance.sendmail.call_args[0][2])
    assert "Chilkoot, Chugach National Forest" in body
    assert "Forks, Olympic National Park" in body


def test_digest_email_subject_multiple_facilities(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    payloads = [
        make_payload_at(facility="Chilkoot", site="1"),
        make_payload_at(facility="Chilkoot", site="2"),
        make_payload_at(facility="Forks", site="3"),
    ]
    send_email_digest("to@example.com", payloads, make_settings(), DIGEST_SCAN)
    raw = instance.sendmail.call_args[0][2]
    assert _decode_subject(raw) == "3 sites available — 2 campgrounds [Jul 16-18]"


def test_digest_email_subject_omits_dates_when_mixed(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    payloads = [
        make_payload_at(site="1", check_in=date(2026, 7, 16), check_out=date(2026, 7, 18)),
        make_payload_at(site="2", check_in=date(2026, 7, 20), check_out=date(2026, 7, 22)),
    ]
    send_email_digest("to@example.com", payloads, make_settings(), DIGEST_SCAN)
    raw = instance.sendmail.call_args[0][2]
    subject = _decode_subject(raw)
    assert "[" not in subject
    assert subject == "2 sites available — Chilkoot"


def test_digest_email_body_groups_by_facility(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    payloads = [
        make_payload_at(facility="Chilkoot", site="10"),
        make_payload_at(facility="Chilkoot", site="11"),
        make_payload_at(facility="Forks", site="99"),
    ]
    send_email_digest("to@example.com", payloads, make_settings(), DIGEST_SCAN)
    body = _decode_email_body(instance.sendmail.call_args[0][2])
    assert "Chilkoot" in body
    assert "Forks" in body
    assert "Site 10" in body
    assert "Site 11" in body
    assert "Site 99" in body
    assert body.index("Chilkoot") < body.index("Forks")
    assert "https://www.recreation.gov/camping/campsites/10" in body
    assert "https://www.recreation.gov/camping/campsites/99" in body


def test_digest_email_noop_when_empty(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    send_email_digest("to@example.com", [], make_settings(), DIGEST_SCAN)
    mock_smtp.assert_not_called()


def test_digest_email_one_smtp_send_for_many_sites(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    payloads = [make_payload_at(site=str(i)) for i in range(50)]
    send_email_digest("to@example.com", payloads, make_settings(), DIGEST_SCAN)
    assert instance.sendmail.call_count == 1


def test_digest_email_subject_cross_month_dates(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    payloads = [make_payload_at(check_in=date(2026, 7, 30), check_out=date(2026, 8, 1))]
    send_email_digest("to@example.com", payloads, make_settings(), DIGEST_SCAN)
    raw = instance.sendmail.call_args[0][2]
    assert _decode_subject(raw) == "1 site available — Chilkoot [Jul 30-Aug 1]"


# ---------------------------------------------------------------------------
# Digest Telegram
# ---------------------------------------------------------------------------


def test_digest_telegram_lists_all_sites(mocker):
    mock_post = mocker.patch("core.notifier.requests.post")
    mock_post.return_value.ok = True
    payloads = [
        make_payload_at(facility="Chilkoot", site="23"),
        make_payload_at(facility="Chilkoot", site="24"),
        make_payload_at(facility="Forks", site="5"),
    ]
    send_telegram_digest("123456", payloads, make_settings(), DIGEST_SCAN)
    text = mock_post.call_args[1]["json"]["text"]
    assert "0 of 3 sites are in your Recreation.gov cart" in text
    assert "Chilkoot" in text
    assert "Forks" in text
    assert "https://www.recreation.gov/camping/campsites/23" in text
    assert "https://www.recreation.gov/camping/campsites/5" in text


def test_digest_telegram_includes_recreation_area(mocker):
    mock_post = mocker.patch("core.notifier.requests.post")
    mock_post.return_value.ok = True
    payloads = [
        make_payload_at(recreation_area="Chugach National Forest"),
        make_payload_at(facility="Forks", site="5"),
    ]
    send_telegram_digest("123456", payloads, make_settings(), DIGEST_SCAN)
    text = mock_post.call_args[1]["json"]["text"]
    assert "📍 Chilkoot, Chugach National Forest" in text


def test_digest_telegram_skips_when_no_token(mocker):
    mock_post = mocker.patch("core.notifier.requests.post")
    payloads = [make_payload_at()]
    send_telegram_digest("123456", payloads, make_settings(telegram_bot_token=""), DIGEST_SCAN)
    mock_post.assert_not_called()


def test_digest_telegram_noop_when_empty(mocker):
    mock_post = mocker.patch("core.notifier.requests.post")
    send_telegram_digest("123456", [], make_settings(), DIGEST_SCAN)
    mock_post.assert_not_called()


def test_digest_telegram_truncates_long_message(mocker):
    mock_post = mocker.patch("core.notifier.requests.post")
    mock_post.return_value.ok = True
    payloads = [make_payload_at(site=str(i)) for i in range(200)]
    send_telegram_digest("123456", payloads, make_settings(), DIGEST_SCAN)
    text = mock_post.call_args[1]["json"]["text"]
    assert len(text) <= 4096
    assert "more — see all: https://cb.example.com/scans/1/results" in text


def test_digest_telegram_raises_on_api_error(mocker):
    mock_post = mocker.patch("core.notifier.requests.post")
    mock_post.return_value.ok = False
    mock_post.return_value.status_code = 429
    with pytest.raises(RuntimeError, match="429"):
        send_telegram_digest("123456", [make_payload_at()], make_settings(), DIGEST_SCAN)


def test_digest_telegram_cross_month_dates(mocker):
    mock_post = mocker.patch("core.notifier.requests.post")
    mock_post.return_value.ok = True
    payloads = [make_payload_at(check_in=date(2026, 7, 30), check_out=date(2026, 8, 1))]
    send_telegram_digest("123456", payloads, make_settings(), DIGEST_SCAN)
    text = mock_post.call_args[1]["json"]["text"]
    assert "Thu, Jul 30 – Sat, Aug 1" in text


# ---------------------------------------------------------------------------
# Two-phase notifier: notify_available / notify_cart_results
# ---------------------------------------------------------------------------


def _payload(cart_added=False):
    return NotificationPayload(
        facility_name="Big Meadow", site_name="07", campsite_type="STANDARD",
        booking_date=date(2026, 7, 11), booking_end_date=date(2026, 7, 13),
        booking_url="https://rec.gov/1", cart_added=cart_added, nights=2,
    )


def _scan(auto_book=False, email=True, telegram=False):
    s = MagicMock()
    s.id = 7
    s.name = "Big Meadow weekend"
    s.nights = 2
    s.search_windows = [{"start_date": "2026-07-10", "end_date": "2026-07-20"}]
    s.auto_book = auto_book
    s.notify_via_email = email
    s.notify_via_telegram = telegram
    s.user.email = "u@e.com"
    s.user.telegram_chat_id = "123" if telegram else None
    return s


def test_notify_available_sends_email(mocker):
    send = mocker.patch("core.notifier.send_email_available")
    notify_available(_scan(), [_payload()], MagicMock())
    send.assert_called_once()


def test_notify_available_skips_email_when_disabled(mocker):
    send = mocker.patch("core.notifier.send_email_available")
    notify_available(_scan(email=False), [_payload()], MagicMock())
    send.assert_not_called()


def test_notify_cart_results_sends_digest_email(mocker):
    send = mocker.patch("core.notifier.send_email_digest")
    notify_cart_results(_scan(), [_payload(cart_added=True)], MagicMock())
    send.assert_called_once()


def test_notify_available_swallows_send_error(mocker):
    mocker.patch("core.notifier.send_email_available", side_effect=RuntimeError("smtp"))
    # must not raise
    notify_available(_scan(), [_payload()], MagicMock())


# The runner marks rows notified only when notify_available reports delivery.

def test_notify_available_reports_delivery_on_success(mocker):
    mocker.patch("core.notifier.send_email_available")
    assert notify_available(_scan(), [_payload()], MagicMock()) is True


def test_notify_available_reports_failure_when_every_channel_raises(mocker):
    mocker.patch("core.notifier.send_email_available", side_effect=RuntimeError("smtp"))
    mocker.patch("core.notifier.send_telegram_available", side_effect=RuntimeError("tg"))
    assert notify_available(_scan(telegram=True), [_payload()], MagicMock()) is False


def test_notify_available_partial_delivery_counts_as_delivered(mocker, caplog):
    mocker.patch("core.notifier.send_email_available", side_effect=RuntimeError("smtp down"))
    send_tg = mocker.patch("core.notifier.send_telegram_available")
    assert notify_available(_scan(telegram=True), [_payload()], MagicMock()) is True
    send_tg.assert_called_once()
    assert "Available email failed: smtp down" in caplog.text


def test_notify_available_reports_failure_when_no_channel_is_enabled(mocker):
    mocker.patch("core.notifier.send_email_available")
    mocker.patch("core.notifier.send_telegram_available")
    assert notify_available(_scan(email=False, telegram=False), [_payload()], MagicMock()) is False


def test_notify_available_telegram_without_bot_token_is_not_delivered(mocker):
    mock_post = mocker.patch("core.notifier.requests.post")
    settings = make_settings(telegram_bot_token="")
    assert notify_available(_scan(email=False, telegram=True), [_payload()], settings) is False
    mock_post.assert_not_called()


def test_notify_available_partial_delivery_through_real_transports(mocker):
    mocker.patch("core.notifier.smtplib.SMTP", side_effect=OSError("connection refused"))
    mock_post = mocker.patch("core.notifier.requests.post")
    mock_post.return_value.ok = True
    assert notify_available(_scan(telegram=True), [_payload()], make_settings()) is True


def test_notify_available_fails_when_real_transports_fail(mocker):
    mocker.patch("core.notifier.smtplib.SMTP", side_effect=OSError("connection refused"))
    mock_post = mocker.patch("core.notifier.requests.post")
    mock_post.return_value.ok = False
    mock_post.return_value.status_code = 502
    assert notify_available(_scan(telegram=True), [_payload()], make_settings()) is False


def test_notify_available_sends_telegram(mocker):
    send_tg = mocker.patch("core.notifier.send_telegram_available")
    notify_available(_scan(telegram=True), [_payload()], MagicMock())
    send_tg.assert_called_once()


def test_notify_available_skips_telegram_when_disabled(mocker):
    send_tg = mocker.patch("core.notifier.send_telegram_available")
    notify_available(_scan(telegram=False), [_payload()], MagicMock())
    send_tg.assert_not_called()


def test_notify_cart_results_sends_digest_telegram(mocker):
    mocker.patch("core.notifier.send_email_digest")
    send_tg = mocker.patch("core.notifier.send_telegram_digest")
    notify_cart_results(_scan(telegram=True), [_payload(cart_added=True)], MagicMock())
    send_tg.assert_called_once()


def test_notify_cart_results_swallows_send_error(mocker):
    mocker.patch("core.notifier.send_email_digest", side_effect=RuntimeError("smtp down"))
    # must not raise
    notify_cart_results(_scan(), [_payload(cart_added=True)], MagicMock())


def test_notify_available_noop_when_empty(mocker):
    mock_email = mocker.patch("core.notifier.send_email_available")
    mock_tg = mocker.patch("core.notifier.send_telegram_available")
    notify_available(_scan(telegram=True), [], MagicMock())
    mock_email.assert_not_called()
    mock_tg.assert_not_called()


def test_notify_cart_results_noop_when_empty(mocker):
    mock_email_avail = mocker.patch("core.notifier.send_email_available")
    mock_tg_avail = mocker.patch("core.notifier.send_telegram_available")
    mock_email_digest = mocker.patch("core.notifier.send_email_digest")
    mock_tg_digest = mocker.patch("core.notifier.send_telegram_digest")
    notify_cart_results(_scan(telegram=True), [], MagicMock())
    mock_email_avail.assert_not_called()
    mock_tg_avail.assert_not_called()
    mock_email_digest.assert_not_called()
    mock_tg_digest.assert_not_called()


# ---------------------------------------------------------------------------
# Scan-stopped notification (all preferred windows in the past)
# ---------------------------------------------------------------------------


def test_scan_stopped_email_explains_reason(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    send_scan_stopped_email("to@example.com", AlertScan(3, "Yosemite trip", [], 1), make_settings())
    body = _decode_email_body(instance.sendmail.call_args[0][2])
    assert "Yosemite trip" in body
    assert "past" in body.lower()


def test_scan_stopped_email_uses_generic_label_when_scan_unnamed(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    send_scan_stopped_email("to@example.com", AlertScan(3, None, [], 1), make_settings())
    body = _decode_email_body(instance.sendmail.call_args[0][2])
    assert "Your scan" in body


def test_notify_scan_stopped_sends_email_when_enabled(mocker):
    send = mocker.patch("core.notifier.send_scan_stopped_email")
    scan = _scan(email=True)
    scan.name = "Yosemite trip"
    notify_scan_stopped(scan, MagicMock())
    send.assert_called_once()
    to, alert_scan, _ = send.call_args[0]
    assert to == "u@e.com"
    assert alert_scan.name == "Yosemite trip" and alert_scan.id == 7


def test_notify_scan_stopped_skips_when_email_disabled(mocker):
    send = mocker.patch("core.notifier.send_scan_stopped_email")
    notify_scan_stopped(_scan(email=False), MagicMock())
    send.assert_not_called()


def test_notify_scan_stopped_swallows_send_error(mocker):
    mocker.patch("core.notifier.send_scan_stopped_email", side_effect=RuntimeError("smtp down"))
    # must not raise
    notify_scan_stopped(_scan(email=True), MagicMock())


# Container logs ship to Grafana Cloud; recipients' addresses must not.

def test_sent_email_logs_mask_the_recipient(mocker, caplog):
    mocker.patch("core.notifier.smtplib.SMTP")
    caplog.set_level("INFO", logger="core.notifier")
    send_password_reset_email("camper@example.com", "https://x/reset?token=t", make_settings())
    assert "camper@example.com" not in caplog.text
    assert "c***@example.com" in caplog.text


# ---------------------------------------------------------------------------
# Availability email / Telegram transport
# ---------------------------------------------------------------------------


def _sent_message(instance):
    return message_from_string(instance.sendmail.call_args[0][2])


def test_available_email_is_multipart_with_html(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    notify_available(_scan(), [_payload()], make_settings())
    msg = _sent_message(instance)
    assert msg.is_multipart()
    types = [part.get_content_type() for part in msg.get_payload()]
    assert types == ["text/plain", "text/html"]
    html = msg.get_payload()[1].get_payload(decode=True).decode("utf-8")
    assert "Book this site now" in html
    assert "https://cb.example.com/scans/7" in html


def test_available_email_logs_mask_the_recipient(mocker, caplog):
    mocker.patch("core.notifier.smtplib.SMTP")
    caplog.set_level("INFO", logger="core.notifier")
    notify_available(_scan(), [_payload()], make_settings())
    assert "u@e.com" not in caplog.text
    assert "u***@e.com" in caplog.text


def test_telegram_available_skips_when_no_token(mocker):
    mock_post = mocker.patch("core.notifier.requests.post")
    send_telegram_available("123", [_payload()], make_settings(telegram_bot_token=""), DIGEST_SCAN)
    mock_post.assert_not_called()


def test_telegram_available_raises_on_api_error(mocker):
    mock_post = mocker.patch("core.notifier.requests.post")
    mock_post.return_value.ok = False
    mock_post.return_value.status_code = 403
    with pytest.raises(RuntimeError, match="403"):
        send_telegram_available("123", [_payload()], make_settings(), DIGEST_SCAN)



def test_notify_cart_results_sidecar_down_sends_nothing(mocker, caplog):
    caplog.set_level("INFO", logger="core.notifier")
    sends = [mocker.patch(f"core.notifier.{name}") for name in (
        "send_email_available", "send_telegram_available", "send_email_digest", "send_telegram_digest")]
    notify_cart_results(
        _scan(email=True, telegram=True), [_payload()], MagicMock(), sidecar_available=False
    )
    for send in sends:
        send.assert_not_called()
    assert "already alerted" in caplog.text


def test_digest_email_is_multipart_with_html(mocker):
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    instance = mock_smtp.return_value.__enter__.return_value
    notify_cart_results(_scan(), [_payload(cart_added=True)], make_settings())
    msg = _sent_message(instance)
    assert [part.get_content_type() for part in msg.get_payload()] == ["text/plain", "text/html"]


def test_every_smtp_connection_has_a_timeout(mocker):
    # A mail server that never answers must not freeze a scan (#152).
    from core.alerts import AlertScan
    from core.notifier import send_feedback_email, send_scan_stopped_email
    mock_smtp = mocker.patch("core.notifier.smtplib.SMTP")
    s = make_settings(app_base_url="https://app.example.com")
    send_password_reset_email("to@example.com", "https://x/reset", s)
    send_feedback_email("to@example.com", "/p", "u@example.com", "hi", s)
    send_scan_stopped_email("to@example.com", AlertScan(1, "Yosemite", [], 1), s)
    assert [c.kwargs.get("timeout") for c in mock_smtp.call_args_list] == [30, 30, 30]
