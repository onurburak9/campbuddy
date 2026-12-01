"""The pure half of production login observability.

`reason=login_failed` used to be all a failed sign-in ever said. These cover
how the signals collected during `_login` become a closed-set `login_detail`,
how Recreation.gov's error text is reduced to something safe to ship to
Grafana Cloud, and the shape of the `recgov_login` event line.
"""
import json
import logging
import re

import pytest

from playwright_service import login_outcome as lo


def signals(**overrides):
    base = {
        "form_rendered": True,
        "blocked_page": False,
        "submitted": True,
        "auth_status": None,
        "auth_error": None,
        "unmatched_auth_posts": 0,
        "logged_in": False,
    }
    base.update(overrides)
    return base


# --------------------------------------------------------------------------
# classify_login
# --------------------------------------------------------------------------

def test_a_logged_in_session_has_no_failure_detail():
    assert lo.classify_login(signals(logged_in=True, auth_status=200)) is None


def test_the_production_400_is_a_challenge():
    """The failure #76 found: reCAPTCHA scored the session too low."""
    s = signals(auth_status=400, auth_error="additional challenge required")
    assert lo.classify_login(s) == lo.DETAIL_CHALLENGE_REQUIRED


def test_challenge_matching_ignores_case():
    s = signals(auth_status=400, auth_error="Additional Challenge Required")
    assert lo.classify_login(s) == lo.DETAIL_CHALLENGE_REQUIRED


def test_any_other_4xx_is_a_rejection():
    s = signals(auth_status=401, auth_error="invalid username or password")
    assert lo.classify_login(s) == lo.DETAIL_AUTH_REJECTED


def test_a_5xx_is_a_rejection_too():
    assert lo.classify_login(signals(auth_status=503)) == lo.DETAIL_AUTH_REJECTED


def test_a_successful_auth_reply_without_the_marker_is_called_out():
    """Accepted credentials but the page never showed the account button —
    e.g. an MFA prompt or a changed marker — is not a rejection."""
    s = signals(auth_status=200, logged_in=False)
    assert lo.classify_login(s) == lo.DETAIL_NO_LOGGED_IN_MARKER


def test_submit_with_no_auth_reply_is_a_silent_rejection():
    assert lo.classify_login(signals(auth_status=None)) == lo.DETAIL_NO_AUTH_REQUEST


def test_a_missing_form_is_stale_selectors():
    s = signals(form_rendered=False, submitted=False)
    assert lo.classify_login(s) == lo.DETAIL_STALE_SELECTORS


def test_a_blocked_page_wins_over_a_missing_form():
    """A WAF page has no form either; the block is the cause."""
    s = signals(form_rendered=False, blocked_page=True, submitted=False)
    assert lo.classify_login(s) == lo.DETAIL_EDGE_BLOCK


def test_unsubmitted_with_a_rendered_form_is_unknown():
    s = signals(form_rendered=True, submitted=False)
    assert lo.classify_login(s) == lo.DETAIL_UNKNOWN


def test_every_classification_is_in_the_closed_set():
    cases = [
        signals(auth_status=400, auth_error="additional challenge required"),
        signals(auth_status=401),
        signals(auth_status=200),
        signals(),
        signals(form_rendered=False, submitted=False),
        signals(form_rendered=False, blocked_page=True, submitted=False),
        signals(submitted=False),
    ]
    for s in cases:
        assert lo.classify_login(s) in lo.LOGIN_DETAILS


def test_login_details_are_label_safe():
    """They are used as Grafana labels, like the cart_add reason codes."""
    for detail in lo.LOGIN_DETAILS:
        assert re.fullmatch(r"[a-z_]+", detail), detail


# --------------------------------------------------------------------------
# auth_error_text — Recreation.gov's error, safe to ship to Grafana Cloud
# --------------------------------------------------------------------------

def test_the_error_field_is_extracted():
    body = json.dumps({"error": "additional challenge required"})
    assert lo.auth_error_text(body) == "additional challenge required"


def test_message_is_used_when_there_is_no_error_field():
    assert lo.auth_error_text(json.dumps({"message": "locked"})) == "locked"


def test_a_successful_reply_yields_no_text_and_no_token():
    """A 200 carries a JWT and the full account object (#77)."""
    body = json.dumps({"access_token": "eyJhbGciOi.PAYLOAD.SIG",
                       "account": {"email": "a@b.com", "phone": "555"}})
    assert lo.auth_error_text(body) is None


def test_email_addresses_in_the_error_are_masked():
    body = json.dumps({"error": "account camper@example.com is locked"})
    out = lo.auth_error_text(body)
    assert "camper@example.com" not in out
    assert "locked" in out


def test_error_text_is_length_capped():
    out = lo.auth_error_text(json.dumps({"error": "x" * 5000}))
    assert len(out) <= lo.AUTH_ERROR_MAX_CHARS


def test_non_json_bodies_are_not_shipped():
    """An HTML error page could carry anything; keep only the status."""
    assert lo.auth_error_text("<html>Access denied for a@b.com</html>") is None


@pytest.mark.parametrize("body", ["", None, "[]", "null", '"text"'])
def test_degenerate_bodies_yield_nothing(body):
    assert lo.auth_error_text(body) is None


# --------------------------------------------------------------------------
# LoginFailed
# --------------------------------------------------------------------------

def test_login_failed_message_names_the_detail_and_server_error():
    e = lo.LoginFailed(lo.DETAIL_CHALLENGE_REQUIRED, status=400,
                       server_error="additional challenge required")
    msg = str(e)
    assert "log in" in msg.lower()
    assert "challenge_required" in msg
    assert "400" in msg
    assert "additional challenge required" in msg


def test_login_failed_message_without_a_reply():
    msg = str(lo.LoginFailed(lo.DETAIL_NO_AUTH_REQUEST))
    assert "no_auth_request" in msg


def test_login_failed_rejects_details_outside_the_closed_set():
    assert lo.LoginFailed("free text").detail == lo.DETAIL_UNKNOWN


# --------------------------------------------------------------------------
# recgov_login event + sidecar log format
# --------------------------------------------------------------------------

def test_login_event_is_logfmt_and_tagged():
    line = lo.login_event(result="failure", login_detail="challenge_required",
                          auth_status=400, duration_ms=1234)
    assert line.startswith("event=recgov_login ")
    assert "result=failure" in line
    assert "login_detail=challenge_required" in line
    assert "auth_status=400" in line
    assert "duration_ms=1234" in line


def test_login_event_quotes_values_with_spaces():
    line = lo.login_event(result="failure", auth_error="additional challenge required")
    assert 'auth_error="additional challenge required"' in line


def test_login_event_drops_missing_fields():
    line = lo.login_event(result="success", auth_error=None, login_detail=None)
    assert "auth_error" not in line
    assert "login_detail" not in line


def test_sidecar_log_format_lets_logfmt_find_the_event_key():
    """Python's default format renders `INFO:name:event=...`, which Loki's
    logfmt parser reads as one key — `event` would never match."""
    record = logging.LogRecord("playwright_service.browser", logging.INFO, __file__, 1,
                               lo.login_event(result="success"), None, None)
    rendered = logging.Formatter(lo.LOG_FORMAT).format(record)
    assert re.search(r"\sevent=recgov_login(\s|$)", rendered)


def _classifier_deployed_before_login_detail(error: str) -> str:
    """Frozen copy of core.events.classify_cart_error as it was before this
    change — what the app image still runs while a deploy is half-done."""
    text = error.lower()
    if "disabled" in text:
        return "button_disabled"
    if "order-details redirect" in text:
        return "no_redirect"
    if "user:" in text or "input#password" in text or "log in" in text:
        return "login_failed"
    if "http " in text or "connection" in text or "count mismatch" in text or "connect" in text:
        return "sidecar_error"
    return "unknown"


@pytest.mark.parametrize("failure", [
    lo.LoginFailed(lo.DETAIL_CHALLENGE_REQUIRED, status=400, server_error="additional challenge required"),
    lo.LoginFailed(lo.DETAIL_AUTH_REJECTED, status=503),
    lo.LoginFailed(lo.DETAIL_NO_AUTH_REQUEST),
    lo.LoginFailed(lo.DETAIL_STALE_SELECTORS),
])
def test_the_previous_app_release_still_reads_these_as_login_failures(failure):
    """The old classifier checks "log in" before "http " — a message without
    "log in" would be logged as sidecar_error or unknown."""
    assert _classifier_deployed_before_login_detail(str(failure)) == "login_failed"


# --------------------------------------------------------------------------
# reply_shape — what a 200 says about the sign-in, without its contents
# --------------------------------------------------------------------------

SUCCESS_REPLY = json.dumps({
    "access_token": "eyJhbGciOi.PAYLOAD.SIG",
    "account": {"email": "camper@example.com", "x_flag": True, "pass_holder": True},
    "prompt_mfa": True,
    "requires_verification": False,
})


def test_top_level_key_names_are_reported():
    assert lo.reply_shape(SUCCESS_REPLY)["keys"] == [
        "access_token", "account", "prompt_mfa", "requires_verification"]


def test_only_true_auth_flow_flags_are_reported():
    assert lo.reply_shape(SUCCESS_REPLY)["flags"] == ["prompt_mfa"]


def test_flags_about_the_person_inside_the_account_object_are_never_reported():
    """A one-bit flag like pass_holder is still personal data."""
    shape = lo.reply_shape(SUCCESS_REPLY)
    assert "x_flag" not in shape["flags"] and "pass_holder" not in shape["flags"]


def test_top_level_true_flags_that_are_not_auth_related_are_not_reported():
    shape = lo.reply_shape(json.dumps({"is_senior": True, "mfa_required": True}))
    assert shape["flags"] == ["mfa_required"]


def test_no_value_from_the_reply_survives_in_the_shape():
    flat = json.dumps(lo.reply_shape(SUCCESS_REPLY))
    assert "eyJhbGciOi" not in flat
    assert "camper@example.com" not in flat


def test_keys_that_are_not_identifier_shaped_are_dropped():
    """A map keyed by data (an email, an id with spaces) must not leak its keys."""
    shape = lo.reply_shape(json.dumps({"camper@example.com": 1, "ok": True, "has space": 1}))
    assert shape["keys"] == ["ok"]


def test_nested_names_are_kept_for_the_local_file_only():
    nested = lo.reply_shape(SUCCESS_REPLY)["nested"]
    assert nested["account"] == ["email", "pass_holder", "x_flag"]


@pytest.mark.parametrize("body", ["", None, "not json", "[1,2]"])
def test_unparseable_replies_have_an_empty_shape(body):
    assert lo.reply_shape(body) == {"keys": [], "flags": [], "nested": {}}


# --------------------------------------------------------------------------
# has_verification_notice — the Grafana-safe reduction of the modal's text
# --------------------------------------------------------------------------

@pytest.mark.parametrize("text", [
    "Additional Verification Required We weren't able to verify that you're human just yet.",
    "Please complete the reCAPTCHA challenge below and try again.",
    "we weren’t able to verify that you’re human",  # curly apostrophe
])
def test_the_recreation_gov_notice_is_recognised(text):
    assert lo.has_verification_notice(text) is True


@pytest.mark.parametrize("text", ["", None, "Log In to Recreation.gov Email Password"])
def test_an_ordinary_modal_is_not_a_notice(text):
    assert lo.has_verification_notice(text) is False
