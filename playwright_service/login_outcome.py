"""Why a production Recreation.gov sign-in failed, in a form Grafana can count.

`_login` used to wait 45s for the logged-in marker and raise a selector
timeout, so every failure collapsed into `reason=login_failed` with no cause.
The reason already exists — Recreation.gov's auth endpoint answers with a
status and an `error` field (#76: `400 "additional challenge required"`) — it
just was never captured outside `login_diagnose`.

This module is the pure half: classifying collected signals into a closed-set
`login_detail`, reducing the auth reply to text that is safe to ship to
Grafana Cloud, and rendering the `recgov_login` event line. It must not import
`core/` — the sidecar image only contains `playwright_service/`.
"""
import json
import re

LOGIN_EVENT = "recgov_login"

# Recreation.gov's sign-in endpoint (`POST /api/accounts/login/v2/`, #76).
# If this ever stops matching, every failure would read as no_auth_request;
# `unmatched_auth_posts` in the event is the guard that makes such a miss
# visible: POSTs that look like auth (see AUTH_LIKE) but don't match this.
AUTH_PATH = "/api/accounts/login"
AUTH_LIKE = re.compile(r"login|log-in|signin|sign-in|auth", re.IGNORECASE)

DETAIL_CHALLENGE_REQUIRED = "challenge_required"  # 4xx "additional challenge required": low reCAPTCHA score
DETAIL_AUTH_REJECTED = "auth_rejected"            # any other 4xx/5xx from the auth endpoint
DETAIL_NO_AUTH_REQUEST = "no_auth_request"        # submitted, auth endpoint never answered
DETAIL_NO_LOGGED_IN_MARKER = "no_logged_in_marker"  # auth 2xx, account button never appeared
DETAIL_STALE_SELECTORS = "stale_selectors"        # login form never rendered
DETAIL_EDGE_BLOCK = "edge_block"                  # page itself was blocked/challenged
DETAIL_UNKNOWN = "unknown"

# Closed set: used as a Grafana label. Mirrored by core.events.LOGIN_DETAILS
# (the app image can't import this module); a test keeps the two in step.
LOGIN_DETAILS = frozenset({
    DETAIL_CHALLENGE_REQUIRED,
    DETAIL_AUTH_REJECTED,
    DETAIL_NO_AUTH_REQUEST,
    DETAIL_NO_LOGGED_IN_MARKER,
    DETAIL_STALE_SELECTORS,
    DETAIL_EDGE_BLOCK,
    DETAIL_UNKNOWN,
})

# Same shape as the app's format (main.py): a space before the message, so
# `| logfmt` sees `event=...` as its own key. Python's default
# `LEVEL:name:message` glues the first key onto the logger name.
LOG_FORMAT = "%(asctime)s %(levelname)s %(name)s — %(message)s"

BLOCK_MARKERS = (
    "access denied", "reference #", "request unsuccessful", "attention required",
    "cloudflare", "akamai", "perimeterx", "incapsula", "datadome",
    "unusual traffic", "are you a robot", "verify you are human",
)

AUTH_ERROR_MAX_CHARS = 200
_ERROR_KEYS = ("error", "message", "detail", "reason", "title")
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(\.[\w-]+)+")


def looks_blocked(title: str, body_text: str) -> bool:
    haystack = f"{title} {body_text}".lower()
    return any(m in haystack for m in BLOCK_MARKERS)


def classify_login(signals: dict) -> str | None:
    """Map signals collected during a sign-in to a `login_detail`.

    Returns None for a successful sign-in. Pure, so every branch is tested.
    """
    if signals.get("logged_in"):
        return None
    if signals.get("blocked_page"):
        return DETAIL_EDGE_BLOCK
    if not signals.get("form_rendered"):
        return DETAIL_STALE_SELECTORS
    if not signals.get("submitted"):
        return DETAIL_UNKNOWN
    status = signals.get("auth_status")
    if status is None:
        return DETAIL_NO_AUTH_REQUEST
    if status >= 400:
        if "challenge" in (signals.get("auth_error") or "").lower():
            return DETAIL_CHALLENGE_REQUIRED
        return DETAIL_AUTH_REJECTED
    return DETAIL_NO_LOGGED_IN_MARKER


def auth_error_text(body: str | None) -> str | None:
    """The human-readable error from an auth reply, or None.

    Whitelist, as in login_diagnose's redaction (#77): only a known error field
    is kept. A successful reply carries a JWT plus name, address and phone, and
    none of that has an error key. What survives goes to Grafana Cloud and
    `scan_results.cart_error`, so emails are masked and the length is capped.
    Non-JSON bodies (HTML error pages) are dropped entirely.
    """
    if not body:
        return None
    try:
        data = json.loads(body)
    except (ValueError, TypeError):
        return None
    if not isinstance(data, dict):
        return None
    for key in _ERROR_KEYS:
        value = data.get(key)
        if isinstance(value, str) and value.strip():
            text = _EMAIL.sub("<email>", value.strip())
            return text[:AUTH_ERROR_MAX_CHARS]
    return None


# Top-level boolean keys worth reporting: they describe the sign-in flow
# (an MFA prompt, a required verification), not the person. Flags about the
# person (pass types, status) are personal data even at one bit, so nested
# objects such as `account` are never descended into for Grafana.
_AUTH_FLOW_FLAG = re.compile(r"mfa|2fa|otp|challenge|verif|prompt|lock|captcha|required", re.I)
_IDENTIFIER = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,39}$")
_MAX_KEYS = 15


def _names(obj: dict) -> list[str]:
    return sorted(k for k in obj if isinstance(k, str) and _IDENTIFIER.match(k))[:_MAX_KEYS]


def reply_shape(body: str | None) -> dict:
    """What an auth reply looks like, never what it contains.

    `keys` and `flags` are safe for Grafana: identifier-shaped top-level key
    names, and the top-level auth-flow booleans that are true. `nested` (key
    names one level down) is for the local debug file only.
    """
    shape = {"keys": [], "flags": [], "nested": {}}
    if not body:
        return shape
    try:
        data = json.loads(body)
    except (ValueError, TypeError):
        return shape
    if not isinstance(data, dict):
        return shape
    shape["keys"] = _names(data)
    shape["flags"] = [k for k in shape["keys"]
                      if data[k] is True and _AUTH_FLOW_FLAG.search(k)]
    shape["nested"] = {k: _names(data[k]) for k in shape["keys"]
                       if isinstance(data[k], dict)}
    return shape


# Recreation.gov's fallback after a low reCAPTCHA score (scan 25, Dec 1):
# "Additional Verification Required — We weren't able to verify that you're
# human just yet. Please complete the reCAPTCHA challenge below and try again."
_VERIFICATION_NOTICE = re.compile(
    r"verify that you.re human|recaptcha challenge|additional verification", re.I)


def has_verification_notice(modal_text: str | None) -> bool:
    """Grafana-safe reduction of the modal's text: the text itself (which
    shows the typed email) stays in the local debug file."""
    return bool(modal_text) and bool(_VERIFICATION_NOTICE.search(modal_text))


class LoginFailed(Exception):
    """A sign-in that did not reach the logged-in state, with its cause."""

    def __init__(self, detail: str, status: int | None = None,
                 server_error: str | None = None):
        self.detail = detail if detail in LOGIN_DETAILS else DETAIL_UNKNOWN
        self.status = status
        self.server_error = server_error
        super().__init__(self._render())

    def _render(self) -> str:
        # Must contain "log in": during a deploy the app image that predates
        # login_detail can receive this text, and its classify_cart_error only
        # recognises a login failure by "log in" (checked before "http ").
        msg = f"Log in to Recreation.gov failed: {self.detail}"
        if self.status is not None:
            msg += f" (HTTP {self.status}"
            msg += f": {self.server_error})" if self.server_error else ")"
        return msg


_WHITESPACE = re.compile(r"\s+")
_NEEDS_QUOTING = re.compile(r'[\s"=]')


def logfmt(**fields) -> str:
    """Single-line logfmt; `None` values are dropped. Same rules as core.events."""
    parts = []
    for key, value in fields.items():
        if value is None:
            continue
        text = _WHITESPACE.sub(" ", str(value)).strip()
        if text == "" or _NEEDS_QUOTING.search(text):
            escaped = text.replace("\\", "\\\\").replace('"', '\\"')
            text = f'"{escaped}"'
        parts.append(f"{key}={text}")
    return " ".join(parts)


def login_event(result: str, **fields) -> str:
    """One line per sign-in attempt. Never pass the account email."""
    return logfmt(event=LOGIN_EVENT, result=result, **fields)
