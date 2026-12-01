"""Unit tests for the DOM-driving half of the sidecar.

These cover `_login`, `_add_single` and `_new_page` — the functions that were
previously only ever mocked out, which is why a Recreation.gov redesign broke
add-to-cart without turning a single test red. A fake page records which
selectors the code actually drives, so a stale selector fails here.
"""
import json
import re
import logging
from types import SimpleNamespace

import pytest

import playwright_service.browser as browser
from playwright_service import debug_artifacts
from playwright_service.login_outcome import LoginFailed


@pytest.fixture(autouse=True)
def debug_dir(tmp_path, monkeypatch):
    """Never let a test write to a real /app/debug."""
    path = tmp_path / "debug"
    monkeypatch.setenv(debug_artifacts.DEBUG_DIR_ENV, str(path))
    monkeypatch.delenv(debug_artifacts.DEBUG_MODES_ENV, raising=False)
    return path


@pytest.fixture(autouse=True)
def no_sleeping(mocker):
    """Strip the anti-bot jitter so the suite stays fast."""
    mocker.patch.object(browser, "_jitter")
    mocker.patch.object(browser.time, "sleep")


class FakeLocator:
    def __init__(self, page, selector, disabled=False):
        self.page = page
        self.selector = selector
        self._disabled = disabled

    @property
    def first(self):
        return self

    def is_disabled(self):
        return self._disabled

    def count(self):
        return 0 if self.selector in self.page.missing else 1

    def hover(self):
        self.page.hovered.append(self.selector)

    def click(self, **kwargs):
        self.page.clicked.append(self.selector)
        self.page._run_click_effect(self.selector)


class FakeKeyboard:
    def __init__(self, page):
        self.page = page

    def type(self, char):
        self.page.typed[self.page.focused] = self.page.typed.get(self.page.focused, "") + char


class FakePage:
    """Minimal stand-in for a Playwright Page that records what it was asked to do."""

    def __init__(self, url="about:blank", missing_selectors=(), disabled_selectors=(),
                 click_effects=None, url_after_cart_click=None, title="", body_text=""):
        self.url = url
        self.title_text = title
        self.body_text = body_text
        self.listeners = {}
        self.facts = {"inner_width": 1440, "path": "/", "title": "Recreation.gov",
                      "modal_open": True, "header": [["BUTTON", "User: T. C.", "T. C."]],
                      "headings": ["Verify your identity"],
                      "modal_text": "Log In to Recreation.gov Email Password Log In",
                      "captcha_widget_rendered": False}
        self.screenshots = []
        self.settled = []
        self.settle_error = None
        self.screenshot_error = None
        self.video = None
        self.missing = set(missing_selectors)
        self.disabled = set(disabled_selectors)
        self.click_effects = click_effects or {}
        self.url_after_cart_click = url_after_cart_click
        self.typed = {}
        self.clicked = []
        self.hovered = []
        self.waited_selectors = []
        self.evaluated = []
        self.goto_urls = []
        self.focused = None
        self.keyboard = FakeKeyboard(self)

    def _run_click_effect(self, selector):
        if selector == browser.CART_SELECTOR and self.url_after_cart_click:
            self.url = self.url_after_cart_click
        effect = self.click_effects.get(selector)
        if effect:
            effect(self)

    def goto(self, url, **kwargs):
        self.goto_urls.append(url)
        self.url = url

    def wait_for_selector(self, selector, **kwargs):
        self.waited_selectors.append(selector)
        if selector in self.missing:
            raise browser.PlaywrightTimeout(f"Timeout waiting for {selector}")

    def click(self, selector, **kwargs):
        if selector in self.missing:
            raise browser.PlaywrightTimeout(f"Timeout waiting for {selector}")
        self.focused = selector
        self.clicked.append(selector)
        self._run_click_effect(selector)

    def hover(self, selector, **kwargs):
        self.hovered.append(selector)

    def wait_for_url(self, matcher, **kwargs):
        # Clicks resolve synchronously here, so the URL is already final.
        if matcher(self.url) if callable(matcher) else matcher in self.url:
            return
        raise browser.PlaywrightTimeout(f"Timeout waiting for url, still at {self.url}")

    def locator(self, selector):
        return FakeLocator(self, selector, disabled=selector in self.disabled)

    def get_by_role(self, role, name=None, exact=False):
        return FakeLocator(self, f"role={role}[name={name}]")

    def wait_for_timeout(self, ms):
        if self.settle_error:
            raise self.settle_error
        self.settled.append(ms)

    def evaluate(self, script, *args):
        self.evaluated.append(script)
        if script == browser.PAGE_FACTS_JS:
            return self.facts
        if "innerText" in script:
            return self.body_text
        return None

    def screenshot(self, path=None, **kwargs):
        if self.screenshot_error:
            raise self.screenshot_error
        self.screenshots.append((path, kwargs))
        with open(path, "wb") as f:
            f.write(b"png")

    def title(self):
        return self.title_text

    def on(self, event, handler):
        self.listeners.setdefault(event, []).append(handler)

    def remove_listener(self, event, handler):
        self.listeners[event].remove(handler)
        if not self.listeners[event]:
            del self.listeners[event]

    def emit_response(self, url, status, body="", method="POST", resource_type="fetch"):
        for handler in list(self.listeners.get("response", [])):
            handler(FakeResponse(url, status, body, method, resource_type))


class FakeRequest:
    def __init__(self, method, resource_type="fetch"):
        self.method = method
        self.resource_type = resource_type


class FakeResponse:
    def __init__(self, url, status, body, method, resource_type="fetch"):
        self.url = url
        self.status = status
        self._body = body
        self.request = FakeRequest(method, resource_type)

    def text(self):
        return self._body


ORDER_DETAILS_URL = "https://www.recreation.gov/camping/reservations/orderdetails?id=abc-123"
CAMPSITE_URL = "https://www.recreation.gov/camping/campsites/42667"


def make_campsite_page(**kwargs):
    kwargs.setdefault("url", "https://www.recreation.gov/")
    # The outdated-browser banner is absent on a current browser.
    kwargs.setdefault("missing_selectors", ["button:has-text('Ignore')"])
    return FakePage(**kwargs)


# --------------------------------------------------------------------------
# _login
# --------------------------------------------------------------------------

def test_login_types_into_the_current_password_field():
    page = FakePage()
    browser._login(page, "u@e.com", "s3cret")
    assert page.typed["input#password"] == "s3cret"


def test_login_types_into_the_current_email_field():
    page = FakePage()
    browser._login(page, "u@e.com", "s3cret")
    assert page.typed["input#email"] == "u@e.com"


def test_login_waits_for_the_logged_in_user_marker():
    page = FakePage()
    browser._login(page, "u@e.com", "s3cret")
    assert browser.LOGGED_IN_SELECTOR in page.waited_selectors


def test_login_raises_when_the_logged_in_marker_never_appears():
    page = FakePage(missing_selectors=[browser.LOGGED_IN_SELECTOR])
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")


# The cause of a failed sign-in. Before this, every failure was a 45s
# selector timeout and `reason=login_failed` said nothing about why.

AUTH_URL = "https://www.recreation.gov/api/accounts/login/v2/"
SUBMIT = f"role=button[name={browser.SUBMIT_BUTTON_NAME}]"
CHALLENGE_BODY = json.dumps({"error": "additional challenge required"})


def failing_login_page(on_submit=None, **kwargs):
    """A page whose logged-in marker never appears; `on_submit(page)` runs when
    the Log In button is clicked, to simulate what the network does."""
    kwargs.setdefault("missing_selectors", [browser.LOGGED_IN_SELECTOR])
    effects = {SUBMIT: on_submit} if on_submit else {}
    return FakePage(click_effects=effects, **kwargs)


def marker_waits(page):
    return page.waited_selectors.count(browser.LOGGED_IN_SELECTOR)


def test_the_production_400_is_reported_as_a_challenge():
    page = failing_login_page(lambda p: p.emit_response(AUTH_URL, 400, CHALLENGE_BODY))
    with pytest.raises(LoginFailed) as exc:
        browser._login(page, "u@e.com", "s3cret")
    assert exc.value.detail == "challenge_required"
    assert exc.value.status == 400
    assert exc.value.server_error == "additional challenge required"


def test_a_rejected_sign_in_stops_waiting_instead_of_burning_the_timeout():
    page = failing_login_page(lambda p: p.emit_response(AUTH_URL, 400, CHALLENGE_BODY))
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    assert marker_waits(page) == 1


def test_no_auth_reply_is_reported_as_a_silent_rejection():
    page = failing_login_page()
    with pytest.raises(LoginFailed) as exc:
        browser._login(page, "u@e.com", "s3cret")
    assert exc.value.detail == "no_auth_request"
    assert exc.value.status is None


def test_the_marker_wait_is_bounded_by_attempts_not_wall_clock():
    page = failing_login_page()
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    assert marker_waits(page) == browser.LOGIN_TIMEOUT_MS // browser.LOGIN_POLL_MS


def test_an_accepted_sign_in_without_the_marker_keeps_waiting_then_says_so():
    page = failing_login_page(lambda p: p.emit_response(AUTH_URL, 200, "{}"))
    with pytest.raises(LoginFailed) as exc:
        browser._login(page, "u@e.com", "s3cret")
    assert exc.value.detail == "no_logged_in_marker"
    assert marker_waits(page) == browser.LOGIN_TIMEOUT_MS // browser.LOGIN_POLL_MS


def test_a_missing_form_is_reported_as_stale_selectors():
    page = FakePage(missing_selectors=[browser.EMAIL_SELECTOR])
    with pytest.raises(LoginFailed) as exc:
        browser._login(page, "u@e.com", "s3cret")
    assert exc.value.detail == "stale_selectors"


def test_a_blocked_login_page_is_reported_as_an_edge_block():
    page = FakePage(missing_selectors=[browser.EMAIL_SELECTOR], title="Access Denied")
    with pytest.raises(LoginFailed) as exc:
        browser._login(page, "u@e.com", "s3cret")
    assert exc.value.detail == "edge_block"


def test_get_requests_and_other_hosts_are_not_mistaken_for_the_auth_reply():
    def network(p):
        p.emit_response(AUTH_URL, 400, CHALLENGE_BODY, method="GET")
        p.emit_response("https://www.google.com/recaptcha/api2/reload", 400, CHALLENGE_BODY)
    page = failing_login_page(network)
    with pytest.raises(LoginFailed) as exc:
        browser._login(page, "u@e.com", "s3cret")
    assert exc.value.detail == "no_auth_request"


def test_the_response_listener_is_removed_after_a_successful_sign_in():
    """_add_all reuses the page; a leftover listener would keep firing on
    every campsite page."""
    page = FakePage(click_effects={SUBMIT: lambda p: p.emit_response(AUTH_URL, 200, "{}")})
    browser._login(page, "u@e.com", "s3cret")
    assert page.listeners == {}


def test_the_response_listener_is_removed_when_sign_in_fails():
    page = failing_login_page(lambda p: p.emit_response(AUTH_URL, 400, CHALLENGE_BODY))
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    assert page.listeners == {}


def login_events(caplog):
    return [r.getMessage() for r in caplog.records if "event=recgov_login" in r.getMessage()]


def test_a_failed_sign_in_emits_one_event_with_the_detail(caplog):
    caplog.set_level(logging.INFO, logger="playwright_service.browser")
    page = failing_login_page(lambda p: p.emit_response(AUTH_URL, 400, CHALLENGE_BODY))
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    (line,) = login_events(caplog)
    assert "result=failure" in line
    assert "login_detail=challenge_required" in line
    assert "auth_status=400" in line
    assert 'auth_error="additional challenge required"' in line
    assert "duration_ms=" in line


def test_a_successful_sign_in_emits_a_success_event(caplog):
    caplog.set_level(logging.INFO, logger="playwright_service.browser")
    page = FakePage(click_effects={SUBMIT: lambda p: p.emit_response(AUTH_URL, 200, "{}")})
    browser._login(page, "u@e.com", "s3cret")
    (line,) = login_events(caplog)
    assert "result=success" in line
    assert "login_detail" not in line


def test_auth_like_posts_the_matcher_missed_are_counted(caplog):
    """If AUTH_PATH ever stops matching, failures would all read as
    no_auth_request. A non-zero count beside that says the matcher is wrong."""
    caplog.set_level(logging.INFO, logger="playwright_service.browser")

    def network(p):
        p.emit_response("https://www.recreation.gov/api/v3/auth/signin", 400, CHALLENGE_BODY)
    page = failing_login_page(network)
    with pytest.raises(LoginFailed) as exc:
        browser._login(page, "u@e.com", "s3cret")
    assert exc.value.detail == "no_auth_request"
    (line,) = login_events(caplog)
    assert "unmatched_auth_posts=1" in line


def test_unrelated_posts_do_not_look_like_a_matcher_miss(caplog):
    """Recreation.gov fires other POSTs around sign-in; counting all of them
    would raise a false alarm on every correct match."""
    caplog.set_level(logging.INFO, logger="playwright_service.browser")

    def network(p):
        p.emit_response("https://www.recreation.gov/api/session/ping", 200, "{}")
        p.emit_response("https://www.recreation.gov/api/events?src=login", 200, "{}")
        p.emit_response(AUTH_URL, 400, CHALLENGE_BODY)
    page = failing_login_page(network)
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    (line,) = login_events(caplog)
    assert "unmatched_auth_posts=0" in line


def test_a_versioned_auth_path_still_matches():
    page = failing_login_page(lambda p: p.emit_response(
        "https://www.recreation.gov/api/accounts/login/v3/", 400, CHALLENGE_BODY))
    with pytest.raises(LoginFailed) as exc:
        browser._login(page, "u@e.com", "s3cret")
    assert exc.value.detail == "challenge_required"


def test_no_values_are_read_from_a_successful_auth_reply(caplog):
    """A 2xx is the JWT plus the account object (#77). Only its key names and
    top-level auth-flow flags are taken (see reply_shape); never a value."""
    caplog.set_level(logging.INFO, logger="playwright_service.browser")
    page = failing_login_page(lambda p: p.emit_response(
        AUTH_URL, 200, json.dumps({"message": "Welcome back, Jane Doe"})))
    with pytest.raises(LoginFailed) as exc:
        browser._login(page, "u@e.com", "s3cret")
    assert exc.value.detail == "no_logged_in_marker"
    assert "Jane Doe" not in str(exc.value)
    assert all("Jane Doe" not in r.getMessage() for r in caplog.records)


def test_the_account_email_never_reaches_the_logs(caplog):
    caplog.set_level(logging.DEBUG)
    page = failing_login_page(lambda p: p.emit_response(
        AUTH_URL, 400, json.dumps({"error": "u@e.com needs additional challenge"})))
    with pytest.raises(LoginFailed) as exc:
        browser._login(page, "u@e.com", "s3cret")
    assert all("u@e.com" not in r.getMessage() for r in caplog.records)
    assert "u@e.com" not in str(exc.value)
    assert all("s3cret" not in r.getMessage() for r in caplog.records)


# --------------------------------------------------------------------------
# _add_single
# --------------------------------------------------------------------------

def test_add_single_succeeds_when_order_details_page_is_reached():
    page = make_campsite_page(url_after_cart_click=ORDER_DETAILS_URL)
    result = browser._add_single(page, CAMPSITE_URL, "10-12-2026", "10-14-2026")
    assert result["success"] is True
    assert result["error"] is None


def test_add_single_fails_when_click_does_not_reach_order_details():
    """A cumulative cart badge must not be mistaken for this site being added."""
    page = make_campsite_page(url_after_cart_click=None)
    result = browser._add_single(page, CAMPSITE_URL, "10-12-2026", "10-14-2026")
    assert result["success"] is False
    assert CAMPSITE_URL in result["error"]


def test_add_single_reports_a_disabled_add_button_instead_of_timing_out():
    page = make_campsite_page(disabled_selectors=[browser.CART_SELECTOR])
    result = browser._add_single(page, CAMPSITE_URL, "10-12-2026", "10-14-2026")
    assert result["success"] is False
    assert "disabled" in result["error"].lower()


def test_add_single_does_not_click_a_disabled_add_button():
    page = make_campsite_page(disabled_selectors=[browser.CART_SELECTOR])
    browser._add_single(page, CAMPSITE_URL, "10-12-2026", "10-14-2026")
    assert browser.CART_SELECTOR not in page.clicked


def test_add_single_injects_the_requested_stay_dates():
    page = make_campsite_page(url_after_cart_click=ORDER_DETAILS_URL)
    browser._add_single(page, CAMPSITE_URL, "10-12-2026", "10-14-2026")
    session_script = page.evaluated[0]
    assert "10/12/2026" in session_script
    assert "10/14/2026" in session_script


def test_add_single_reports_how_long_the_attempt_took():
    """Feeds the cart-add latency panel in Grafana."""
    page = make_campsite_page(url_after_cart_click=ORDER_DETAILS_URL)
    result = browser._add_single(page, CAMPSITE_URL, "10-12-2026", "10-14-2026")
    assert isinstance(result["duration_ms"], int)
    assert result["duration_ms"] >= 0


def test_add_single_reports_duration_on_failure_too():
    page = make_campsite_page(url_after_cart_click=None)
    result = browser._add_single(page, CAMPSITE_URL, "10-12-2026", "10-14-2026")
    assert isinstance(result["duration_ms"], int)


def test_add_all_reports_duration_when_a_site_raises():
    def explode(page, *args):
        raise RuntimeError("nav failed")

    import unittest.mock as m
    with m.patch.object(browser, "_add_single", side_effect=RuntimeError("nav failed")):
        results = browser._add_all(FakePage(), [
            {"booking_url": "u1", "check_in": "10-12-2026", "check_out": "10-14-2026"}])
    assert isinstance(results[0]["duration_ms"], int)
    assert results[0]["success"] is False


def test_add_single_survives_a_missing_outdated_browser_banner():
    page = make_campsite_page(url_after_cart_click=ORDER_DETAILS_URL)
    result = browser._add_single(page, CAMPSITE_URL, "10-12-2026", "10-14-2026")
    assert result["success"] is True


# --------------------------------------------------------------------------
# _new_page
# --------------------------------------------------------------------------

class FakeContext:
    def __init__(self, kwargs):
        self.kwargs = kwargs
        self.init_scripts = []
        self.closed = False
        self.page = None

    def add_init_script(self, script):
        self.init_scripts.append(script)

    def new_page(self):
        self.page = FakePage()
        return self.page

    def close(self):
        self.closed = True


class FakeBrowser:
    def __init__(self, launch_kwargs=None, connected=True):
        self.launch_kwargs = launch_kwargs or {}
        self.contexts = []
        self._connected = connected
        self.closed = False

    def is_connected(self):
        return self._connected

    def new_context(self, **kwargs):
        context = FakeContext(kwargs)
        self.contexts.append(context)
        return context

    def close(self):
        self.closed = True

    @property
    def context(self):
        return self.contexts[-1]


class FakeChromium:
    def __init__(self):
        self.browser = None

    def launch(self, **kwargs):
        self.browser = FakeBrowser(kwargs)
        return self.browser


class FakePlaywright:
    def __init__(self):
        self.chromium = FakeChromium()


class FakePlaywrightHandle:
    """Stand-in for the object returned by sync_playwright().start()."""

    def __init__(self):
        self.stopped = False

    def stop(self):
        self.stopped = True


@pytest.fixture(autouse=True)
def reset_shared_browser():
    browser.shutdown_browser(wait=False)
    yield
    browser.shutdown_browser(wait=False)


def test_launch_is_headed_by_default(monkeypatch):
    """Headless Chromium is silently rejected by Recreation.gov's bot checks."""
    monkeypatch.delenv("PLAYWRIGHT_HEADLESS", raising=False)
    p = FakePlaywright()
    browser._launch_browser(p)
    assert p.chromium.browser.launch_kwargs["headless"] is False


def test_launch_can_be_forced_headless_for_local_debugging(monkeypatch):
    monkeypatch.setenv("PLAYWRIGHT_HEADLESS", "true")
    p = FakePlaywright()
    browser._launch_browser(p)
    assert p.chromium.browser.launch_kwargs["headless"] is True


def test_context_does_not_spoof_the_user_agent():
    """A faked UA version contradicted navigator.userAgentData and tripped detection."""
    fake = FakeBrowser()
    browser._new_context(fake)
    assert "user_agent" not in fake.context.kwargs


def test_context_does_not_spoof_client_hint_headers():
    fake = FakeBrowser()
    browser._new_context(fake)
    headers = fake.context.kwargs.get("extra_http_headers", {})
    assert not any(h.startswith("sec-ch-ua") for h in headers)


def test_context_injects_no_fingerprint_script():
    """patchright hides automation itself; a hand-patched navigator is a tell."""
    fake = FakeBrowser()
    browser._new_context(fake)
    assert fake.context.init_scripts == []


def test_context_sends_no_extra_headers():
    fake = FakeBrowser()
    browser._new_context(fake)
    assert "extra_http_headers" not in fake.context.kwargs


def test_context_uses_the_real_window_instead_of_an_emulated_viewport():
    fake = FakeBrowser()
    browser._new_context(fake)
    assert fake.context.kwargs["no_viewport"] is True
    assert "viewport" not in fake.context.kwargs


def test_launch_drives_google_chrome_when_installed(monkeypatch, tmp_path):
    chrome = tmp_path / "chrome"
    chrome.touch()
    monkeypatch.setattr(browser, "CHROME_PATH", str(chrome))
    monkeypatch.delenv("PLAYWRIGHT_CHANNEL", raising=False)
    p = FakePlaywright()
    browser._launch_browser(p)
    assert p.chromium.browser.launch_kwargs["channel"] == "chrome"


def test_launch_falls_back_to_bundled_chromium_without_chrome(monkeypatch, tmp_path):
    """Chrome has no linux/arm64 build, so arm64 images don't have it."""
    monkeypatch.setattr(browser, "CHROME_PATH", str(tmp_path / "missing"))
    monkeypatch.delenv("PLAYWRIGHT_CHANNEL", raising=False)
    p = FakePlaywright()
    browser._launch_browser(p)
    assert p.chromium.browser.launch_kwargs["channel"] is None


def test_empty_channel_forces_bundled_chromium(monkeypatch, tmp_path):
    chrome = tmp_path / "chrome"
    chrome.touch()
    monkeypatch.setattr(browser, "CHROME_PATH", str(chrome))
    monkeypatch.setenv("PLAYWRIGHT_CHANNEL", "")
    p = FakePlaywright()
    browser._launch_browser(p)
    assert p.chromium.browser.launch_kwargs["channel"] is None


def test_explicit_channel_wins(monkeypatch, tmp_path):
    monkeypatch.setattr(browser, "CHROME_PATH", str(tmp_path / "missing"))
    monkeypatch.setenv("PLAYWRIGHT_CHANNEL", "chrome")
    p = FakePlaywright()
    browser._launch_browser(p)
    assert p.chromium.browser.launch_kwargs["channel"] == "chrome"


def test_launch_keeps_software_webgl_on_a_gpu_less_host():
    """Without it a GPU-less browser has no WebGL at all; patchright drops it."""
    assert "--enable-unsafe-swiftshader" in browser.LAUNCH_ARGS


def test_launch_does_not_duplicate_patchrights_own_flags():
    assert "--disable-blink-features=AutomationControlled" not in browser.LAUNCH_ARGS


def test_browser_build_names_the_channel(monkeypatch):
    """browser_type.name reads "chromium" for Chrome too."""
    monkeypatch.setenv("PLAYWRIGHT_CHANNEL", "chrome")
    page = SimpleNamespace(context=SimpleNamespace(browser=SimpleNamespace(
        browser_type=SimpleNamespace(name="chromium"), version="143.0.7499.40")))
    assert browser._browser_build(page) == "chrome/143.0.7499.40"


def test_browser_build_without_a_channel_names_the_engine(monkeypatch):
    monkeypatch.setenv("PLAYWRIGHT_CHANNEL", "")
    page = SimpleNamespace(context=SimpleNamespace(browser=SimpleNamespace(
        browser_type=SimpleNamespace(name="chromium"), version="147.0.7727.15")))
    assert browser._browser_build(page) == "chromium/147.0.7727.15"


# --------------------------------------------------------------------------
# Shared browser lifecycle
#
# browser.close() never returns for headed Chromium in the sidecar container —
# it leaves zombie processes and wedges the container. So the browser is
# launched once and reused; isolation comes from a per-request context.
# --------------------------------------------------------------------------

def test_browser_is_launched_once_and_reused(mocker):
    launch = mocker.patch.object(browser, "_launch_browser", return_value=FakeBrowser())
    mocker.patch.object(browser, "_start_playwright", return_value=FakePlaywrightHandle())
    assert browser.get_shared_browser() is browser.get_shared_browser()
    assert launch.call_count == 1


def test_browser_is_relaunched_after_it_crashes(mocker):
    dead, fresh = FakeBrowser(connected=False), FakeBrowser(connected=True)
    mocker.patch.object(browser, "_launch_browser", side_effect=[dead, fresh])
    mocker.patch.object(browser, "_start_playwright", return_value=FakePlaywrightHandle())
    browser.get_shared_browser()
    assert browser.get_shared_browser() is fresh


def test_each_request_gets_its_own_context(mocker):
    """Contexts must not be shared — two users' credentials would mix."""
    fake = FakeBrowser()
    mocker.patch.object(browser, "_launch_browser", return_value=fake)
    mocker.patch.object(browser, "_start_playwright", return_value=FakePlaywrightHandle())
    browser._with_page(lambda page: None)
    browser._with_page(lambda page: None)
    assert len(fake.contexts) == 2


def test_context_is_closed_after_the_work_finishes(mocker):
    fake = FakeBrowser()
    mocker.patch.object(browser, "_launch_browser", return_value=fake)
    mocker.patch.object(browser, "_start_playwright", return_value=FakePlaywrightHandle())
    browser._with_page(lambda page: "done")
    assert fake.context.closed is True


def test_context_is_closed_when_the_work_raises(mocker):
    fake = FakeBrowser()
    mocker.patch.object(browser, "_launch_browser", return_value=fake)
    mocker.patch.object(browser, "_start_playwright", return_value=FakePlaywrightHandle())

    def boom(page):
        raise RuntimeError("nav failed")

    with pytest.raises(RuntimeError):
        browser._with_page(boom)
    assert fake.context.closed is True


def test_the_shared_browser_is_not_closed_between_requests(mocker):
    """Closing it per request is exactly what hangs the sidecar."""
    fake = FakeBrowser()
    mocker.patch.object(browser, "_launch_browser", return_value=fake)
    mocker.patch.object(browser, "_start_playwright", return_value=FakePlaywrightHandle())
    browser._with_page(lambda page: None)
    assert fake.closed is False


def test_shutdown_stops_playwright_to_reap_chrome(mocker):
    """browser.close() never returns, but playwright.stop() reaps every chrome
    process — without it the container cannot be stopped by Docker at all."""
    handle = FakePlaywrightHandle()
    mocker.patch.object(browser, "_start_playwright", return_value=handle)
    mocker.patch.object(browser, "_launch_browser", return_value=FakeBrowser())
    browser.get_shared_browser()
    browser.shutdown_browser()
    assert handle.stopped is True


def test_shutdown_is_safe_when_no_browser_was_ever_started():
    browser.shutdown_browser()  # must not raise


def test_shutdown_survives_a_playwright_stop_failure(mocker):
    handle = FakePlaywrightHandle()
    mocker.patch.object(handle, "stop", side_effect=RuntimeError("driver gone"))
    mocker.patch.object(browser, "_start_playwright", return_value=handle)
    mocker.patch.object(browser, "_launch_browser", return_value=FakeBrowser())
    browser.get_shared_browser()
    browser.shutdown_browser()  # must not raise
    assert browser._browser_state["browser"] is None


def test_add_to_cart_returns_an_error_dict_when_the_browser_cannot_start(mocker):
    mocker.patch.object(browser, "_start_playwright", side_effect=RuntimeError("no display"))
    result = browser.add_to_cart("https://rec.gov/1", "u@e.com", "pw", "10-12-2026", "10-14-2026")
    assert result["success"] is False
    assert "no display" in result["error"]


def test_add_to_cart_batch_returns_one_error_per_site_when_the_browser_cannot_start(mocker):
    mocker.patch.object(browser, "_start_playwright", side_effect=RuntimeError("no display"))
    sites = [{"booking_url": "u1", "check_in": "10-12-2026", "check_out": "10-14-2026"},
             {"booking_url": "u2", "check_in": "10-12-2026", "check_out": "10-14-2026"}]
    results = browser.add_to_cart_batch("u@e.com", "pw", sites)
    assert len(results) == 2
    assert all(r["success"] is False for r in results)


def test_an_unexpected_error_still_emits_an_event_and_propagates(caplog, mocker):
    """A navigation failure isn't a classified rejection, but it must not
    vanish from the recgov_login stream either."""
    caplog.set_level(logging.INFO, logger="playwright_service.browser")
    page = FakePage()
    mocker.patch.object(page, "goto", side_effect=RuntimeError("net::ERR_CONNECTION_RESET"))
    with pytest.raises(RuntimeError):
        browser._login(page, "u@e.com", "s3cret")
    (line,) = login_events(caplog)
    assert "result=failure" in line
    assert "login_detail=unknown" in line
    assert "error_type=RuntimeError" in line
    assert page.listeners == {}


# --------------------------------------------------------------------------
# Evidence of what the page showed — scan 24 got a 200 and still never saw
# the account button, and nothing recorded why.
# --------------------------------------------------------------------------

ACCEPTED = json.dumps({"access_token": "eyJ.x.y", "prompt_mfa": True,
                       "account": {"email": "u@e.com", "pass_holder": True}})


def accepted_but_no_marker(**kwargs):
    return failing_login_page(lambda p: p.emit_response(AUTH_URL, 200, ACCEPTED), **kwargs)


def test_the_marker_wait_also_stops_at_the_clock_deadline(mocker):
    """Polls can each take longer than LOGIN_POLL_MS on the droplet; scan 24's
    sign-in ran to 90s."""
    clock = iter(range(0, 10_000, 10))  # every monotonic() call advances 10s
    mocker.patch.object(browser.time, "monotonic", side_effect=lambda: next(clock))
    page = failing_login_page()
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    assert marker_waits(page) < browser.LOGIN_TIMEOUT_MS // browser.LOGIN_POLL_MS


def test_a_failure_saves_a_viewport_screenshot(debug_dir):
    """Full-page capture resizes the page while it works; on the 1-vCPU VPS it
    timed out at 10s and left the page shrunk for the rest of the video
    (scan 25). The viewport is what the user would have seen anyway."""
    page = accepted_but_no_marker()
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    ((path, kwargs),) = page.screenshots
    assert path.startswith(str(debug_dir)) and path.endswith("-login.png")
    assert kwargs["full_page"] is False
    assert kwargs["timeout"] == debug_artifacts.SCREENSHOT_TIMEOUT_MS


def test_the_failure_facts_file_records_what_the_page_showed(debug_dir):
    def network(p):
        p.emit_response(AUTH_URL, 200, ACCEPTED)
        p.emit_response("https://www.recreation.gov/api/accounts/verify?token=abc", 200, "{}")
    page = failing_login_page(network)
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    (facts_file,) = debug_dir.glob("*-login.json")
    facts = json.loads(facts_file.read_text())
    assert facts["login_detail"] == "no_logged_in_marker"
    assert facts["page"]["headings"] == ["Verify your identity"]
    assert ["POST", "/api/accounts/verify", 200] in facts["requests_after_submit"]
    assert "token=abc" not in facts_file.read_text()
    assert facts["auth_shape"]["nested"]["account"] == ["email", "pass_holder"]


def test_the_facts_file_never_holds_the_password_or_token(debug_dir):
    page = accepted_but_no_marker()
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    text = next(debug_dir.glob("*-login.json")).read_text()
    assert "s3cret" not in text
    assert "eyJ.x.y" not in text


def test_the_event_points_at_the_saved_files(debug_dir, caplog):
    caplog.set_level(logging.INFO, logger="playwright_service.browser")
    page = accepted_but_no_marker()
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    (line,) = login_events(caplog)
    artifact = re.search(r"artifact=(\S+)", line).group(1)
    assert (debug_dir / f"{artifact}-login.png").exists()
    assert (debug_dir / f"{artifact}-login.json").exists()


def test_the_event_carries_grafana_safe_page_facts(caplog):
    caplog.set_level(logging.INFO, logger="playwright_service.browser")
    page = accepted_but_no_marker()
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    (line,) = login_events(caplog)
    assert "inner_width=1440" in line
    assert "url_path=/" in line
    assert "modal_open=true" in line
    assert "auth_flags=prompt_mfa" in line
    assert "auth_keys=access_token,account,prompt_mfa" in line
    assert "auth_replies=1" in line
    assert re.search(r"form_ms=\d+", line) and re.search(r"submit_ms=\d+", line)


def test_header_labels_never_reach_the_event(caplog):
    """The account button's label carries the holder's name."""
    caplog.set_level(logging.INFO, logger="playwright_service.browser")
    page = accepted_but_no_marker()
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    assert all("T. C." not in r.getMessage() for r in caplog.records)
    assert all("Verify your identity" not in r.getMessage() for r in caplog.records)
    assert all("pass_holder" not in r.getMessage() for r in caplog.records)


def test_a_failing_screenshot_does_not_change_the_outcome(debug_dir):
    page = accepted_but_no_marker()
    page.screenshot_error = RuntimeError("Timeout 10000ms exceeded")
    with pytest.raises(LoginFailed) as exc:
        browser._login(page, "u@e.com", "s3cret")
    assert exc.value.detail == "no_logged_in_marker"
    assert list(debug_dir.glob("*-login.json"))  # the facts file still lands


def test_no_artifact_is_claimed_when_nothing_could_be_written(monkeypatch, tmp_path, caplog):
    caplog.set_level(logging.INFO, logger="playwright_service.browser")
    blocker = tmp_path / "file"
    blocker.write_text("x")
    monkeypatch.setenv(debug_artifacts.DEBUG_DIR_ENV, str(blocker / "sub"))
    page = accepted_but_no_marker()
    with pytest.raises(LoginFailed) as exc:
        browser._login(page, "u@e.com", "s3cret")
    assert exc.value.detail == "no_logged_in_marker"
    (line,) = login_events(caplog)
    assert "artifact=" not in line


def test_a_successful_sign_in_takes_no_screenshot():
    page = FakePage(click_effects={SUBMIT: lambda p: p.emit_response(AUTH_URL, 200, "{}")})
    browser._login(page, "u@e.com", "s3cret")
    assert page.screenshots == []


# --------------------------------------------------------------------------
# Opt-in video and trace
# --------------------------------------------------------------------------

class FakeTracing:
    def __init__(self):
        self.started = None
        self.stopped_path = None

    def start(self, **kwargs):
        self.started = kwargs

    def stop(self, path=None):
        self.stopped_path = path
        with open(path, "wb") as f:
            f.write(b"zip")


class FakeVideo:
    def __init__(self, path):
        self._path = path

    def path(self):
        return self._path


def run_session(mocker, work):
    fake = FakeBrowser()
    mocker.patch.object(browser, "_launch_browser", return_value=fake)
    mocker.patch.object(browser, "_start_playwright", return_value=FakePlaywrightHandle())
    browser._with_page(work)
    return fake.context


def test_video_is_off_unless_opted_in(mocker):
    context = run_session(mocker, lambda page: None)
    assert "record_video_dir" not in context.kwargs


def test_opting_in_records_and_names_a_video(mocker, monkeypatch, debug_dir, caplog):
    caplog.set_level(logging.INFO, logger="playwright_service.browser")
    monkeypatch.setenv(debug_artifacts.DEBUG_MODES_ENV, "video")

    def work(page):
        raw = debug_dir / "video-tmp" / "a1b2c3.webm"
        raw.parent.mkdir(parents=True, exist_ok=True)
        raw.write_bytes(b"webm")
        page.video = FakeVideo(str(raw))

    context = run_session(mocker, work)
    assert context.kwargs["record_video_dir"] == str(debug_dir / "video-tmp")
    (video,) = debug_dir.glob("*.webm")
    assert "event=debug_artifact" in caplog.text and f"file={video.name}" in caplog.text


def test_the_trace_starts_only_after_the_auth_reply(mocker, monkeypatch, debug_dir):
    """The password travels in the auth request; a trace started earlier
    would capture it."""
    monkeypatch.setenv(debug_artifacts.DEBUG_MODES_ENV, "trace")
    seen = {}

    def work(page):
        page.context = type("Ctx", (), {"tracing": FakeTracing()})()
        page.missing.add(browser.LOGGED_IN_SELECTOR)

        def on_submit(p):
            seen["trace_at_submit"] = p.context.tracing.started
            p.emit_response(AUTH_URL, 200, "{}")
        page.click_effects[SUBMIT] = on_submit
        seen["page"] = page
        with pytest.raises(LoginFailed):
            browser._login(page, "u@e.com", "s3cret")

    context = run_session(mocker, work)
    assert seen["trace_at_submit"] is None
    assert seen["page"].context.tracing.started == {"screenshots": True, "snapshots": True}


def test_the_trace_is_saved_before_the_context_closes(mocker, monkeypatch, debug_dir):
    monkeypatch.setenv(debug_artifacts.DEBUG_MODES_ENV, "trace")
    tracing = FakeTracing()

    def work(page):
        browser._session_state["active"]["trace_started"] = True

    fake = FakeBrowser()
    mocker.patch.object(browser, "_launch_browser", return_value=fake)
    mocker.patch.object(browser, "_start_playwright", return_value=FakePlaywrightHandle())
    original = fake.new_context

    def new_context(**kwargs):
        ctx = original(**kwargs)
        ctx.tracing = tracing
        return ctx
    fake.new_context = new_context
    browser._with_page(work)
    assert tracing.stopped_path.endswith("-trace.zip")
    assert list(debug_dir.glob("*-trace.zip"))


def test_a_broken_video_never_breaks_the_session(mocker, monkeypatch):
    monkeypatch.setenv(debug_artifacts.DEBUG_MODES_ENV, "video")

    def work(page):
        page.video = FakeVideo("/nonexistent/x.webm")
        return "done"

    fake = FakeBrowser()
    mocker.patch.object(browser, "_launch_browser", return_value=fake)
    mocker.patch.object(browser, "_start_playwright", return_value=FakePlaywrightHandle())
    assert browser._with_page(work) == "done"


def test_the_session_is_cleared_after_each_context(mocker):
    run_session(mocker, lambda page: None)
    assert browser._session_state["active"] is None


def test_a_redirect_to_a_verification_page_is_recorded(debug_dir):
    """url_path only shows where the page ended up; the facts file keeps the
    navigations in between, e.g. a GET to a verification page."""
    def network(p):
        p.emit_response(AUTH_URL, 200, ACCEPTED)
        p.emit_response("https://www.recreation.gov/account/verify-device?c=1", 200, "",
                        method="GET", resource_type="document")
        p.emit_response("https://www.recreation.gov/static/app.js", 200, "", method="GET",
                        resource_type="script")
    page = failing_login_page(network)
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    requests = json.loads(next(debug_dir.glob("*-login.json")).read_text())["requests_after_submit"]
    assert ["GET", "/account/verify-device", 200] in requests
    assert not any(path.endswith("app.js") for _, path, _ in requests)


# --------------------------------------------------------------------------
# After a 4xx, Recreation.gov renders "Additional Verification Required" and a
# reCAPTCHA widget into the modal. Capture after they've had time to draw.
# --------------------------------------------------------------------------

def challenged_page(**kwargs):
    return failing_login_page(lambda p: p.emit_response(AUTH_URL, 400, CHALLENGE_BODY), **kwargs)


def test_a_rejection_settles_before_capturing():
    page = challenged_page()
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    assert page.settled == [browser.CHALLENGE_SETTLE_MS]
    assert page.screenshots  # captured after the settle


def test_no_settle_when_there_was_no_rejection():
    for page in (failing_login_page(), accepted_but_no_marker()):
        with pytest.raises(LoginFailed):
            browser._login(page, "u@e.com", "s3cret")
        assert page.settled == []


def test_a_failing_settle_does_not_change_the_outcome():
    page = challenged_page()
    page.settle_error = RuntimeError("Target closed")
    with pytest.raises(LoginFailed) as exc:
        browser._login(page, "u@e.com", "s3cret")
    assert exc.value.detail == "challenge_required"


def test_the_settle_is_part_of_the_worst_case_budget():
    assert browser.LOGIN_WORST_CASE_MS >= (
        browser.NAV_TIMEOUT_MS + browser.FORM_TIMEOUT_MS + browser.TYPING_BUDGET_MS
        + browser.LOGIN_TIMEOUT_MS + browser.CHALLENGE_SETTLE_MS
        + debug_artifacts.SCREENSHOT_TIMEOUT_MS)


def test_the_trace_also_starts_on_a_rejection(mocker, monkeypatch, debug_dir):
    """A 4xx used to end the wait before the trace could start, so the one
    case worth tracing had none."""
    monkeypatch.setenv(debug_artifacts.DEBUG_MODES_ENV, "trace")
    seen = {}

    def work(page):
        page.context = type("Ctx", (), {"tracing": FakeTracing()})()
        page.missing.add(browser.LOGGED_IN_SELECTOR)

        def on_submit(p):
            seen["trace_at_submit"] = p.context.tracing.started
            p.emit_response(AUTH_URL, 400, CHALLENGE_BODY)
        page.click_effects[SUBMIT] = on_submit
        seen["page"] = page
        with pytest.raises(LoginFailed):
            browser._login(page, "u@e.com", "s3cret")

    run_session(mocker, work)
    assert seen["trace_at_submit"] is None
    assert seen["page"].context.tracing.started == {"screenshots": True, "snapshots": True}


def test_the_verification_notice_and_widget_are_flagged_in_the_event(caplog):
    caplog.set_level(logging.INFO, logger="playwright_service.browser")
    page = challenged_page()
    page.facts.update(
        modal_text="Log In to Recreation.gov Additional Verification Required We weren't "
                   "able to verify that you're human just yet. camper@example.com",
        captcha_widget_rendered=True)
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    (line,) = login_events(caplog)
    assert "verification_notice=true" in line
    assert "captcha_widget=rendered" in line


def test_absent_notice_and_widget_are_reported_as_such(caplog):
    caplog.set_level(logging.INFO, logger="playwright_service.browser")
    page = challenged_page()
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    (line,) = login_events(caplog)
    assert "verification_notice=false" in line
    assert "captcha_widget=absent" in line


def test_modal_text_goes_to_the_local_file_never_to_the_event(debug_dir, caplog):
    """The modal shows the typed email; it stays on the droplet."""
    caplog.set_level(logging.INFO, logger="playwright_service.browser")
    page = challenged_page()
    page.facts["modal_text"] = "Additional Verification Required camper@example.com"
    with pytest.raises(LoginFailed):
        browser._login(page, "u@e.com", "s3cret")
    assert all("camper@example.com" not in r.getMessage() for r in caplog.records)
    assert all("Additional Verification" not in r.getMessage() for r in caplog.records)
    facts = json.loads(next(debug_dir.glob("*-login.json")).read_text())
    assert "Additional Verification Required" in facts["page"]["modal_text"]


def test_page_facts_collect_the_modal_text_before_page_headings():
    """Ten homepage headings crowded out the notice in scan 25's facts file."""
    js = browser.PAGE_FACTS_JS
    assert "modal_text" in js
    assert js.index("modal_text") < js.index("headings")
    assert js.index("[role=dialog]") < js.index("h1")


def test_the_password_field_is_cleared_before_a_trace_starts(mocker, monkeypatch, debug_dir):
    """Trace snapshots record input values. After a 4xx the modal stays open
    with the password still in its field, so a real-Chromium run found the
    password inside trace.zip. The auth request has already been sent, so
    clearing the field cannot affect the sign-in."""
    monkeypatch.setenv(debug_artifacts.DEBUG_MODES_ENV, "trace")
    order = []

    class RecordingTracing(FakeTracing):
        def start(self, **kwargs):
            order.append("trace")
            super().start(**kwargs)

    def work(page):
        page.context = type("Ctx", (), {"tracing": RecordingTracing()})()
        page.missing.add(browser.LOGGED_IN_SELECTOR)
        real_evaluate = page.evaluate

        def evaluate(script, *args):
            if script == browser.CLEAR_PASSWORD_JS:
                order.append("clear")
            return real_evaluate(script, *args)
        page.evaluate = evaluate
        page.click_effects[SUBMIT] = lambda p: p.emit_response(AUTH_URL, 400, CHALLENGE_BODY)
        with pytest.raises(LoginFailed):
            browser._login(page, "u@e.com", "s3cret")

    run_session(mocker, work)
    assert order == ["clear", "trace"]


def test_no_trace_starts_if_the_password_cannot_be_cleared(mocker, monkeypatch, debug_dir):
    monkeypatch.setenv(debug_artifacts.DEBUG_MODES_ENV, "trace")
    seen = {}

    def work(page):
        page.context = type("Ctx", (), {"tracing": FakeTracing()})()
        page.missing.add(browser.LOGGED_IN_SELECTOR)
        real_evaluate = page.evaluate

        def evaluate(script, *args):
            if script == browser.CLEAR_PASSWORD_JS:
                raise RuntimeError("Execution context was destroyed")
            return real_evaluate(script, *args)
        page.evaluate = evaluate
        page.click_effects[SUBMIT] = lambda p: p.emit_response(AUTH_URL, 400, CHALLENGE_BODY)
        seen["page"] = page
        with pytest.raises(LoginFailed) as exc:
            browser._login(page, "u@e.com", "s3cret")
        seen["detail"] = exc.value.detail

    run_session(mocker, work)
    assert seen["page"].context.tracing.started is None
    assert seen["detail"] == "challenge_required"
