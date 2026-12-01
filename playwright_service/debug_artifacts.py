"""Local-only evidence of what the browser actually showed.

`login_detail` says *that* the logged-in marker never appeared after a 200
(scan 24, Dec 1); only a picture of the page says why. Everything here stays
on the droplet: a screenshot of a logged-in page shows the account holder's
name, and a trace holds session cookies. Grafana only ever gets the session
id, so a `recgov_login` line points at its files.

Files land in PLAYWRIGHT_DEBUG_DIR (default /app/debug, bind-mounted to
./data/debug by docker-compose), owner-only, with a per-kind retention cap.
Fetch them with `docker compose cp playwright:/app/debug ./debug`.

Always on: a full-page screenshot and a facts JSON for every failed sign-in.
Opt-in via PLAYWRIGHT_DEBUG_ARTIFACTS=video,trace: a video of every session,
and a Playwright trace started *after* the auth reply arrives — the request
carrying the password is over by then and never enters the trace.
"""
import json
import os
import secrets
import time
from pathlib import Path

from playwright_service.login_outcome import logfmt

DEBUG_DIR_ENV = "PLAYWRIGHT_DEBUG_DIR"
DEFAULT_DEBUG_DIR = "/app/debug"
DEBUG_MODES_ENV = "PLAYWRIGHT_DEBUG_ARTIFACTS"
MODE_VIDEO = "video"
MODE_TRACE = "trace"
MODES = frozenset({MODE_VIDEO, MODE_TRACE})

# Newest N files kept per kind. Videos and traces are opt-in and bigger.
RETENTION = {".png": 20, ".json": 20, ".webm": 5, ".zip": 5}

# Full-page screenshots under headed SwiftShader can be slow; the default 30s
# would come out of the same HTTP budget the app gives the sidecar.
SCREENSHOT_TIMEOUT_MS = 10_000

VIDEO_SIZE = {"width": 1440, "height": 900}


def debug_dir() -> Path | None:
    """The artifact directory, or None if it can't be used."""
    path = Path(os.getenv(DEBUG_DIR_ENV, DEFAULT_DEBUG_DIR))
    try:
        path.mkdir(parents=True, exist_ok=True)
    except OSError:
        return None
    return path if os.access(path, os.W_OK | os.X_OK) else None


def enabled_modes() -> set[str]:
    raw = os.getenv(DEBUG_MODES_ENV, "")
    return {m.strip().lower() for m in raw.split(",")} & MODES


def new_session_id() -> str:
    """Sortable by time, unique enough for one sidecar."""
    return time.strftime("%Y%m%dT%H%M%SZ", time.gmtime()) + "-" + secrets.token_hex(3)


def restrict(path: Path) -> Path:
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass
    return path


def write_json(directory: Path, name: str, data: dict) -> Path:
    path = directory / name
    path.write_text(json.dumps(data, indent=2, default=str))
    return restrict(path)


def prune(directory: Path, retention: dict = RETENTION) -> None:
    for suffix, keep in retention.items():
        files = sorted(directory.glob(f"*{suffix}"),
                       key=lambda p: p.stat().st_mtime, reverse=True)
        for stale in files[keep:]:
            try:
                stale.unlink()
            except OSError:
                pass


def describe() -> str:
    """One startup line, so a silently disabled capture is visible."""
    directory = debug_dir()
    return logfmt(
        event="debug_artifacts",
        dir=os.getenv(DEBUG_DIR_ENV, DEFAULT_DEBUG_DIR),
        writable="true" if directory else "false",
        modes=",".join(sorted(enabled_modes())) or "none",
    )
