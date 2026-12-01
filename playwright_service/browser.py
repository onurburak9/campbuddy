import logging
import os
import random
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime
from pathlib import Path
from urllib.parse import urlsplit

from playwright_service import debug_artifacts
from playwright_service.login_outcome import (
    AUTH_LIKE,
    AUTH_PATH,
    DETAIL_UNKNOWN,
    LoginFailed,
    auth_error_text,
    classify_login,
    login_event,
    has_verification_notice,
    looks_blocked,
    reply_shape,
)

logger = logging.getLogger(__name__)

try:
    from patchright.sync_api import TimeoutError as PlaywrightTimeout
except ImportError:  # pragma: no cover - sidecar-only dependency
    # The app venv deliberately excludes the browser stack (camply pins pydantic
    # v1, see ADR 005), but its unit tests still import this module.
    class PlaywrightTimeout(Exception):
        pass


LOGIN_URL = "https://www.recreation.gov/log-in"
EMAIL_SELECTOR = "input#email"
PASSWORD_SELECTOR = "input#password"
# The sign-in form is an unclassed submit button inside a modal; its accessible
# name is the only stable handle.
SUBMIT_BUTTON_NAME = "Log In"
LOGGED_IN_SELECTOR = "button[aria-label^='User:']"
CART_SELECTOR = "#add-cart-campsite"
# A successful "Add to Cart" leaves the campsite page for a per-reservation
# order-details URL. That redirect is the only per-site success signal: the
# cart badge is cumulative, so it still reads "1 item in cart" when the *second*
# site of a batch fails.
ORDER_DETAILS_PATH = "/camping/reservations/orderdetails"

# Recreation.gov silently drops logins from headless Chromium — the form spins
# and no auth request is ever sent. Run headed (the container supplies an Xvfb
# display); this switch exists only for local debugging.
HEADLESS_ENV_VAR = "PLAYWRIGHT_HEADLESS"

NAV_TIMEOUT_MS = 30_000
FORM_TIMEOUT_MS = 30_000
H1_TIMEOUT_MS = 30_000
BANNER_TIMEOUT_MS = 1_000
CART_BUTTON_TIMEOUT_MS = 15_000
LOGIN_TIMEOUT_MS = 45_000
# The logged-in marker is polled rather than awaited in one 45s call, so a
# rejection from the auth endpoint ends the wait as soon as it arrives.
LOGIN_POLL_MS = 1_000
# After a 4xx, Recreation.gov renders an "Additional Verification Required"
# notice and a reCAPTCHA widget into the modal. Give them time to draw before
# the failure is captured; scan 25's capture ran before the widget appeared.
CHALLENGE_SETTLE_MS = 5_000
ORDER_DETAILS_TIMEOUT_MS = 20_000
# Human-like typing of email + password plus the jitters around it.
TYPING_BUDGET_MS = 15_000
# The jitters and settle time around one site's add.
SITE_JITTER_BUDGET_MS = 5_000

# Worst case the sidecar can spend, assembled from the timeouts above. The
# app's HTTP timeout must exceed these (core/booking.py, enforced by a test):
# when it didn't, the app gave up 7s before the sidecar answered and the
# sign-in detail was lost (scan 24, Dec 1).
LOGIN_WORST_CASE_MS = (NAV_TIMEOUT_MS + FORM_TIMEOUT_MS + TYPING_BUDGET_MS
                       + LOGIN_TIMEOUT_MS + CHALLENGE_SETTLE_MS
                       + debug_artifacts.SCREENSHOT_TIMEOUT_MS)
SITE_WORST_CASE_MS = (NAV_TIMEOUT_MS + H1_TIMEOUT_MS + BANNER_TIMEOUT_MS
                      + CART_BUTTON_TIMEOUT_MS + ORDER_DETAILS_TIMEOUT_MS
                      + SITE_JITTER_BUDGET_MS)
STOP_TIMEOUT_SECONDS = 30

# Which browser build to drive. Google Chrome is the default: Playwright's
# bundled Chromium renders through SwiftShader under Xvfb and fingerprints
# unlike any real visitor — the leading suspect for reCAPTCHA's "additional
# challenge required" rejections. Chrome has no linux/arm64 build, so when the
# variable is unset and Chrome isn't installed (arm64 images, a dev laptop) the
# bundled Chromium is used; set it to empty to force that. Resolved here rather
# than in entrypoint.sh because `docker compose exec` bypasses the entrypoint.
CHANNEL_ENV_VAR = "PLAYWRIGHT_CHANNEL"
DEFAULT_CHANNEL = "chrome"
# Where `patchright install chrome` puts Google Chrome on Linux.
CHROME_PATH = "/opt/google/chrome/chrome"

# The driver is patchright, a patched Playwright that removes the automation
# tells itself (Runtime.enable leak, navigator.webdriver, --enable-automation
# and friends). There is deliberately no fingerprint-patching init script: a
# hand-rolled navigator.plugins or permissions.query override is itself a
# fingerprint. The user agent is not touched either — overriding it while
# navigator.userAgentData still reported the real build is what produced the
# "outdated browser" interstitial.


def _jitter(lo=300, hi=900):
    time.sleep(random.uniform(lo, hi) / 1000)


def _human_type(page, selector: str, text: str) -> None:
    page.click(selector)
    _jitter(100, 300)
    for char in text:
        page.keyboard.type(char)
        time.sleep(random.uniform(30, 100) / 1000)


def _set_search_session(page, check_in: date, check_out: date) -> None:
    """Inject dates into Recreation.gov's localStorage search session."""
    checkin_str = check_in.strftime("%m/%d/%Y")
    checkout_str = check_out.strftime("%m/%d/%Y")
    page.evaluate(f"""() => {{
        const s = JSON.parse(localStorage.getItem('r1s_search_session') || '{{}}');
        s.checkin_time = '{checkin_str}';
        s.checkout_time = '{checkout_str}';
        localStorage.setItem('r1s_search_session', JSON.stringify(s));
    }}""")


def _channel() -> str | None:
    configured = os.getenv(CHANNEL_ENV_VAR)
    if configured is not None:
        return configured.strip() or None
    return DEFAULT_CHANNEL if os.path.exists(CHROME_PATH) else None


def _browser_build(page) -> str | None:
    # browser_type.name reads "chromium" for Chrome too; the channel is what
    # tells the two apart in the recgov_login stream.
    try:
        name = _channel() or page.context.browser.browser_type.name
        return f"{name}/{page.context.browser.version}"
    except Exception:
        return None


MAX_LOGGED_REQUESTS = 50

# Facts about the page at the moment a sign-in is given up on. inner_width,
# path and modal_open go to Grafana, and modal_text only as the
# verification_notice boolean. The texts themselves (the modal shows the typed
# email; the header shows the account holder's name) go only to the local
# debug file. The modal's own text comes first: in scan 25 ten homepage
# headings crowded the notice out of `headings`.
PAGE_FACTS_JS = """() => {
  const field = document.querySelector(%r);
  const modal = field && (field.closest('[role=dialog], [role=alertdialog], [aria-modal=true]')
                          || field.closest('form'));
  const text = e => (e.innerText || '').trim().replace(/\\s+/g, ' ');
  const visible = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  return {
    modal_text: modal ? text(modal).slice(0, 500) : null,
    captcha_widget_rendered: [...document.querySelectorAll('iframe')]
      .some(f => (f.src || '').includes('recaptcha') && visible(f)),
    inner_width: window.innerWidth,
    path: location.pathname,
    title: document.title,
    modal_open: !!field,
    header: [...document.querySelectorAll('header button, header a, nav button')].slice(0, 30)
      .map(e => [e.tagName, e.getAttribute('aria-label'), text(e).slice(0, 60)]),
    headings: [
      ...document.querySelectorAll('[role=dialog], [role=alertdialog], [role=alert]'),
      ...document.querySelectorAll('h1, h2'),
    ].map(e => text(e).slice(0, 200)).filter(Boolean).slice(0, 10),
  };
}""" % PASSWORD_SELECTOR


def _watch_auth_replies(signals: dict):
    """A response handler that records the sign-in endpoint's reply.

    Only the reply is read — request bodies carry the password. The status and
    the reduced error text are all that is kept (see auth_error_text).
    """
    def on_response(resp):
        try:
            url = resp.url
            if "recreation.gov" not in url:
                return
            method = resp.request.method
            path = urlsplit(url).path
            is_navigation = getattr(resp.request, "resource_type", None) == "document"
            if (signals["submitted"] and len(signals["requests"]) < MAX_LOGGED_REQUESTS
                    and (method != "GET" or "/api/" in path or is_navigation)):
                # Local debug file only: method, path, status. No query
                # strings, no bodies.
                signals["requests"].append([method, path, resp.status])
            if method != "POST":
                return
            if AUTH_PATH in url:
                signals["auth_status"] = resp.status
                signals["auth_replies"] += 1
                try:
                    body = resp.text()
                except Exception:
                    body = None
                # From a 2xx (JWT plus the account object, #77) only key names
                # and top-level auth-flow flags are taken — see reply_shape.
                signals["auth_shape"] = reply_shape(body)
                signals["auth_error"] = auth_error_text(body) if resp.status >= 400 else None
            elif signals["submitted"] and AUTH_LIKE.search(path):
                signals["unmatched_auth_posts"] += 1
        except Exception as e:  # never let observability break the login
            logger.warning("Auth response handler failed: %s", e)
    return on_response


def _settle(page) -> None:
    try:
        page.wait_for_timeout(CHALLENGE_SETTLE_MS)
    except Exception as e:  # evidence must never change the outcome
        logger.warning("Challenge settle skipped: %s", type(e).__name__)


def _drive_login(page, email: str, password: str, signals: dict) -> None:
    # /log-in redirects to the homepage and renders sign-in as a modal.
    page.goto(LOGIN_URL, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
    try:
        page.wait_for_selector(EMAIL_SELECTOR, timeout=FORM_TIMEOUT_MS)
    except PlaywrightTimeout:
        try:
            body = page.evaluate("() => document.body ? document.body.innerText.slice(0, 2000) : ''")
            signals["blocked_page"] = looks_blocked(page.title() or "", body or "")
        except Exception:
            pass
        return
    signals["form_rendered"] = True
    signals["form_ms"] = _elapsed_ms(signals["started"])
    _jitter(600, 1200)
    _human_type(page, EMAIL_SELECTOR, email)
    _jitter(400, 800)
    _human_type(page, PASSWORD_SELECTOR, password)
    _jitter(500, 1000)
    submit = page.get_by_role("button", name=SUBMIT_BUTTON_NAME, exact=True).first
    submit.hover()
    _jitter(200, 500)
    signals["submitted"] = True
    signals["submitted_at"] = time.monotonic()
    submit.click()
    # Bounded by the clock *and* a count: each poll can take longer than
    # LOGIN_POLL_MS on a slow host, and the count alone let the wait overrun.
    deadline = signals["submitted_at"] + LOGIN_TIMEOUT_MS / 1000
    for _ in range(LOGIN_TIMEOUT_MS // LOGIN_POLL_MS):
        if signals["auth_status"] is not None:
            _start_trace(page)
        try:
            page.wait_for_selector(LOGGED_IN_SELECTOR, timeout=LOGIN_POLL_MS)
            signals["logged_in"] = True
            return
        except PlaywrightTimeout:
            status = signals["auth_status"]
            if status is not None and status >= 400:
                # The one case worth tracing: start it before leaving, then let
                # the challenge notice and widget draw before capture.
                _start_trace(page)
                _settle(page)
                return
            if time.monotonic() >= deadline:
                return


def _page_facts(page) -> dict:
    try:
        facts = page.evaluate(PAGE_FACTS_JS)
        return facts if isinstance(facts, dict) else {}
    except Exception as e:
        logger.warning("Page facts not collected: %s", type(e).__name__)
        return {}


def _capture_failure(page, signals: dict, detail: str, facts: dict) -> str | None:
    """Screenshot + facts file for a failed sign-in. Returns the session id if
    anything was written. Never raises: evidence must not change the outcome."""
    session = _current_session()
    directory = session["dir"]
    if directory is None:
        return None
    sid = session["id"]
    written = False
    try:
        shot = directory / f"{sid}-login.png"
        # Viewport only: a full-page capture resizes the page while it works,
        # and on the 1-vCPU VPS it timed out and left the page shrunk.
        page.screenshot(path=str(shot), full_page=False,
                        timeout=debug_artifacts.SCREENSHOT_TIMEOUT_MS)
        debug_artifacts.restrict(shot)
        written = True
    except Exception as e:
        logger.warning("Failure screenshot not saved: %s", type(e).__name__)
    try:
        debug_artifacts.write_json(directory, f"{sid}-login.json", {
            "session": sid,
            "login_detail": detail,
            "auth_status": signals["auth_status"],
            "auth_replies": signals["auth_replies"],
            "auth_error": signals["auth_error"],
            "auth_shape": signals["auth_shape"],
            "requests_after_submit": signals["requests"],
            "form_ms": signals["form_ms"],
            "submit_ms": signals["submit_ms"],
            "browser": _browser_build(page),
            "page": facts,
        })
        written = True
    except Exception as e:
        logger.warning("Failure facts not saved: %s", type(e).__name__)
    debug_artifacts.prune(directory)
    return sid if written else None


def _log_login(page, signals: dict, detail: str | None, **extra) -> None:
    shape = signals["auth_shape"] or {}
    logger.info(login_event(
        result="success" if detail is None else "failure",
        login_detail=detail,
        auth_status=signals["auth_status"],
        auth_replies=signals["auth_replies"],
        unmatched_auth_posts=signals["unmatched_auth_posts"],
        auth_flags=",".join(shape.get("flags") or []) or None,
        auth_keys=",".join(shape.get("keys") or []) or None,
        duration_ms=_elapsed_ms(signals["started"]),
        form_ms=signals["form_ms"],
        submit_ms=signals["submit_ms"],
        browser=_browser_build(page),
        **extra,
        auth_error=signals["auth_error"],
    ))


def _login(page, email: str, password: str) -> None:
    """Sign in, or raise LoginFailed saying why. Emits one recgov_login event."""
    # Normally inside _with_page's session; called directly (selector_check,
    # tests), _login owns a session of its own for the duration.
    owns_session = _session_state["active"] is None
    if owns_session:
        _begin_session()
    try:
        _login_in_session(page, email, password)
    finally:
        if owns_session:
            _session_state["active"] = None


def _login_in_session(page, email: str, password: str) -> None:
    signals = {
        "started": time.monotonic(), "form_ms": None, "submitted_at": None, "submit_ms": None,
        "form_rendered": False, "blocked_page": False, "submitted": False,
        "auth_status": None, "auth_error": None, "auth_replies": 0, "auth_shape": None,
        "unmatched_auth_posts": 0, "requests": [], "logged_in": False,
    }
    on_response = _watch_auth_replies(signals)
    page.on("response", on_response)
    try:
        _drive_login(page, email, password, signals)
    except Exception as e:
        # Navigation errors and the like: not a classified rejection, but they
        # must still show up in the recgov_login stream. Type only — messages
        # can embed URLs and page text.
        _log_login(page, signals, DETAIL_UNKNOWN, error_type=type(e).__name__)
        raise
    finally:
        page.remove_listener("response", on_response)
        if signals["submitted_at"] is not None:
            signals["submit_ms"] = _elapsed_ms(signals["submitted_at"])

    detail = classify_login(signals)
    if detail is None:
        _log_login(page, signals, None)
    else:
        facts = _page_facts(page)
        artifact = _capture_failure(page, signals, detail, facts)
        _log_login(
            page, signals, detail,
            inner_width=facts.get("inner_width"),
            url_path=(facts.get("path") or "")[:80] or None,
            modal_open=None if "modal_open" not in facts else str(bool(facts["modal_open"])).lower(),
            verification_notice=(None if "modal_text" not in facts else
                                 str(has_verification_notice(facts["modal_text"])).lower()),
            captcha_widget=(None if "captcha_widget_rendered" not in facts else
                            "rendered" if facts["captcha_widget_rendered"] else "absent"),
            artifact=artifact,
        )
    if detail is not None:
        raise LoginFailed(detail, status=signals["auth_status"],
                          server_error=signals["auth_error"])
    logger.info("Login successful")


def _elapsed_ms(started: float) -> int:
    return int((time.monotonic() - started) * 1000)


def _add_single(page, booking_url: str, check_in: str, check_out: str) -> dict:
    started = time.monotonic()
    check_in_date = datetime.strptime(check_in.strip(), "%m-%d-%Y").date()
    check_out_date = datetime.strptime(check_out.strip(), "%m-%d-%Y").date()
    _set_search_session(page, check_in_date, check_out_date)
    _jitter(400, 800)
    page.goto(booking_url, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
    page.wait_for_selector("h1", timeout=H1_TIMEOUT_MS)
    _jitter(1500, 2500)
    try:
        page.click("button:has-text('Ignore')", timeout=BANNER_TIMEOUT_MS)
        _jitter(300, 600)
    except PlaywrightTimeout:
        pass
    page.wait_for_selector(CART_SELECTOR, timeout=CART_BUTTON_TIMEOUT_MS)

    add_button = page.locator(CART_SELECTOR)
    if add_button.is_disabled():
        # Already held in this account's cart, or no longer bookable for these
        # dates. Report it rather than burning 30s on an unclickable element.
        return {
            "success": False,
            "error": "Add to Cart is disabled for these dates",
            "duration_ms": _elapsed_ms(started),
        }

    page.hover(CART_SELECTOR)
    _jitter(400, 800)
    add_button.click()
    try:
        page.wait_for_url(
            lambda url: ORDER_DETAILS_PATH in url, timeout=ORDER_DETAILS_TIMEOUT_MS
        )
    except PlaywrightTimeout:
        return {
            "success": False,
            "error": f"No order-details redirect after Add to Cart — still at {page.url}",
            "duration_ms": _elapsed_ms(started),
        }
    logger.info("Added to cart: %s", booking_url)
    return {"success": True, "error": None, "duration_ms": _elapsed_ms(started)}


def _add_all(page, sites: list[dict]) -> list[dict]:
    results = []
    for s in sites:
        started = time.monotonic()
        try:
            results.append(_add_single(page, s["booking_url"], s["check_in"], s["check_out"]))
        except Exception as e:
            logger.error("Cart add failed for %s: %s", s.get("booking_url"), e)
            results.append({
                "success": False, "error": str(e), "duration_ms": _elapsed_ms(started),
            })
    return results


# patchright already adds --disable-blink-features=AutomationControlled and
# strips --enable-automation. The window matches the Xvfb screen, so the site
# renders its desktop layout (the selectors assume it).
#
# --enable-unsafe-swiftshader: the VPS has no GPU, and without this flag Chrome
# exposes no WebGL at all — a far stronger bot signal than a software renderer.
# Stock Playwright passes it by default; patchright drops it.
LAUNCH_ARGS = [
    "--window-size=1440,900",
    "--enable-unsafe-swiftshader",
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
]

# no_viewport: let the real window size through rather than emulating one.
# No extra headers — Chrome sends its own Accept-Language from the locale.
CONTEXT_OPTIONS = {
    "no_viewport": True,
    "locale": "en-US",
    "timezone_id": "America/Los_Angeles",
}


def _start_playwright():
    from patchright.sync_api import sync_playwright

    return sync_playwright().start()


def _launch_browser(p):
    headless = os.getenv(HEADLESS_ENV_VAR, "false").lower() == "true"
    return p.chromium.launch(headless=headless, channel=_channel(), args=LAUNCH_ARGS)


def _new_context(browser_, video_dir=None):
    options = dict(CONTEXT_OPTIONS)
    if video_dir is not None:
        options["record_video_dir"] = str(video_dir)
        options["record_video_size"] = debug_artifacts.VIDEO_SIZE
    return browser_.new_context(**options)


# One browser session (context) at a time runs on the browser thread, so the
# per-session debug state can live in a module global.
_session_state = {"active": None}


def _begin_session() -> dict:
    directory = debug_artifacts.debug_dir()
    modes = debug_artifacts.enabled_modes() if directory else set()
    session = {"id": debug_artifacts.new_session_id(), "dir": directory,
               "modes": modes, "trace_started": False}
    _session_state["active"] = session
    return session


def _current_session() -> dict:
    return _session_state["active"]


# Trace snapshots record input values, and after a 4xx the login modal stays
# open with the password still typed in. Clear the field (the auth request has
# already gone, so this cannot affect the sign-in) before any snapshot exists.
CLEAR_PASSWORD_JS = """() => {
  const field = document.querySelector(%r);
  if (field) field.value = '';
  return !field || field.value === '';
}""" % PASSWORD_SELECTOR


def _start_trace(page) -> None:
    """Begin a trace once the auth reply has arrived: the request carrying the
    password is over by then, and the field holding it is cleared first, so
    the password never enters the trace. If it can't be cleared, no trace."""
    session = _current_session()
    if session["trace_started"] or debug_artifacts.MODE_TRACE not in session["modes"]:
        return
    try:
        if page.evaluate(CLEAR_PASSWORD_JS) is False:
            logger.warning("Trace not started: password field not cleared")
            return
    except Exception as e:
        logger.warning("Trace not started: %s", type(e).__name__)
        return
    try:
        page.context.tracing.start(screenshots=True, snapshots=True)
        session["trace_started"] = True
    except Exception as e:
        logger.warning("Trace not started: %s", type(e).__name__)


def _log_artifact(session: dict, kind: str, path) -> None:
    logger.info(debug_artifacts.logfmt(
        event="debug_artifact", session=session["id"], kind=kind, file=path.name))


def _finish_trace(context, session: dict) -> None:
    if not session["trace_started"]:
        return
    try:
        path = session["dir"] / f"{session['id']}-trace.zip"
        context.tracing.stop(path=str(path))
        debug_artifacts.restrict(path)
        _log_artifact(session, "trace", path)
    except Exception as e:
        logger.warning("Trace not saved: %s", type(e).__name__)


def _finish_video(page, session: dict) -> None:
    try:
        video = page.video
        if video is None:
            return
        src = Path(video.path())
        dest = session["dir"] / f"{session['id']}.webm"
        src.replace(dest)
        debug_artifacts.restrict(dest)
        _log_artifact(session, "video", dest)
    except Exception as e:
        logger.warning("Video not saved: %s", type(e).__name__)


# The browser is launched once and kept alive. Closing a headed Chromium in
# this container never returns: it leaves zombie processes and wedges the
# container so hard that Docker itself cannot kill it. Closing a *context* is
# instant, so per-request isolation comes from contexts instead.
#
# Playwright's sync objects are bound to the thread that created them, and
# FastAPI runs sync endpoints on a threadpool, so every browser operation is
# funnelled through one dedicated thread.
_browser_state = {"playwright": None, "browser": None}
_executor = None
_executor_lock = threading.Lock()


def _get_executor():
    global _executor
    with _executor_lock:
        if _executor is None:
            _executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="playwright")
        return _executor


def run_in_browser_thread(fn):
    """Run `fn` on the single thread that owns the Playwright objects."""
    return _get_executor().submit(fn).result()


def get_shared_browser():
    """The long-lived browser, launched on first use and after a crash."""
    browser_ = _browser_state["browser"]
    if browser_ is not None and browser_.is_connected():
        return browser_
    if browser_ is not None:
        logger.warning("Shared browser died; relaunching")
    if _browser_state["playwright"] is None:
        _browser_state["playwright"] = _start_playwright()
    _browser_state["browser"] = _launch_browser(_browser_state["playwright"])
    return _browser_state["browser"]


def _with_page(work):
    """Run `work(page)` in a throwaway context on the shared browser."""
    session = _begin_session()
    video_dir = (session["dir"] / "video-tmp"
                 if debug_artifacts.MODE_VIDEO in session["modes"] else None)
    page = None
    try:
        context = _new_context(get_shared_browser(), video_dir=video_dir)
        try:
            page = context.new_page()
            return work(page)
        finally:
            _finish_trace(context, session)
            context.close()
            # A video is only finalised once its context is closed.
            if video_dir is not None and page is not None:
                _finish_video(page, session)
                debug_artifacts.prune(session["dir"])
    finally:
        _session_state["active"] = None


def _stop_playwright() -> None:
    playwright = _browser_state["playwright"]
    if playwright is not None:
        playwright.stop()


def shutdown_browser(wait: bool = True) -> None:
    """Release the browser. Call on process shutdown.

    `playwright.stop()` (unlike `browser.close()`, which never returns for a
    headed Chromium here) terminates the driver and reaps every chrome process.
    Skipping it leaves zombies behind and Docker cannot stop the container at
    all — `docker kill` reports "did not receive an exit event".

    The Playwright objects are bound to the browser thread, so the stop has to
    run there too.
    """
    global _executor
    executor = _executor
    stopped_cleanly = True
    if _browser_state["playwright"] is not None:
        try:
            if executor is not None:
                executor.submit(_stop_playwright).result(timeout=STOP_TIMEOUT_SECONDS)
            else:
                _stop_playwright()
        except Exception as e:
            # Never block shutdown on a wedged driver — the task may still be
            # running, so don't join the executor thread below either.
            logger.warning("Playwright shutdown failed: %s", e)
            stopped_cleanly = False
    with _executor_lock:
        if _executor is not None:
            _executor.shutdown(wait=wait and stopped_cleanly)
            _executor = None
    _browser_state["playwright"] = None
    _browser_state["browser"] = None


def _failure(e: Exception) -> dict:
    """The result for an attempt that never reached the cart."""
    result = {"success": False, "error": str(e)}
    if isinstance(e, LoginFailed):
        result["login_detail"] = e.detail
        result["login_status"] = e.status
    return result


def add_to_cart(booking_url: str, email: str, password: str, check_in: str, check_out: str) -> dict:
    def work(page):
        _login(page, email, password)
        return _add_single(page, booking_url, check_in, check_out)

    try:
        return run_in_browser_thread(lambda: _with_page(work))
    except Exception as e:
        logger.error("Playwright error: %s", e)
        return _failure(e)


def add_to_cart_batch(email: str, password: str, sites: list[dict]) -> list[dict]:
    def work(page):
        _login(page, email, password)
        return _add_all(page, sites)

    try:
        return run_in_browser_thread(lambda: _with_page(work))
    except Exception as e:
        logger.error("Batch login/setup error: %s", e)
        return [_failure(e) for _ in sites]
