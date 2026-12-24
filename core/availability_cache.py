"""Share Recreation.gov fetches across scans (#102).

Every scan used to query Recreation.gov on its own. Five scans watching the
same campground and month made five identical requests per interval: load on
Recreation.gov, and on a 1-vCPU host where camply also rate-limits itself to
3 requests/s, so duplicates queue behind each other.

This module caches the two camply calls that hit Recreation.gov for a search:

- the month availability, `RecreationDotGovBase.get_recdotgov_data(campground_id, month)`.
  This is one level above `make_recdotgov_availability_request`, so camply's
  own retries stay inside a single fetch and only parsed data is cached.
- the campsite metadata, `RecreationDotGov.paginate_recdotgov_campsites(facility_id)`,
  which `get_internal_campsites` calls once per campground.

Rules:
- A scan only uses an entry younger than half its own polling interval, capped
  at FRESHNESS_CAP_S. Half, because an entry's age counts from the end of the
  fetch: with the full interval, a 60 s scan would find its own 58 s-old result
  on the next run and really poll every 2 minutes.
- Single flight: the first scan to miss fetches; concurrent scans wanting the
  same key wait for that result instead of fetching too (APScheduler runs scans
  on a thread pool). They wait at most WAIT_CAP_S, then fetch for themselves:
  camply's availability retry can back off for many minutes, and one scan's
  backoff must not hold up the others.
- Failures are never cached; the next scan fetches again.
- Each scan gets its own copy, so in-place processing can't leak between scans.
- A failing availability fetch gives up after AVAILABILITY_RETRY_S (#152).
  camply's own retry backs off for up to 100 minutes (sleeps up to 30), and
  with max_instances=1 every later run of that scan is skipped meanwhile.
  Giving up ends the run as an error; the next interval tries again.

Filtering (campsites, nights, days, equipment, day use) still happens per scan.
See docs/adr/009-share-recreation-gov-fetches.md.
"""
import copy
import logging
import threading
import time
from dataclasses import dataclass
from typing import Any, Callable, Hashable

import tenacity
from camply.providers.recreation_dot_gov.recdotgov_provider import RecreationDotGovBase

from core.events import logfmt

logger = logging.getLogger(__name__)

EVENT = "availability_fetch"
# No scan uses a shared entry older than this, however long its interval.
FRESHNESS_CAP_S = 60.0
# How long a scan waits for another scan's fetch of the same key.
WAIT_CAP_S = 30.0
# How long one availability fetch keeps retrying Recreation.gov errors. Each
# request also has camply's own 30 s timeout, so a fetch ends within about
# AVAILABILITY_RETRY_S + 30 s.
AVAILABILITY_RETRY_S = 45.0


def _retry_sleep(seconds: float) -> None:
    time.sleep(seconds)


def _bounded_availability_request(finder: Any) -> Callable[..., Any]:
    """camply's availability request with a retry that gives up in AVAILABILITY_RETRY_S.

    Raises tenacity.RetryError when it gives up, which camply's
    get_recdotgov_data turns into its usual RuntimeError.
    """
    def request(campground_id, month):
        @tenacity.retry(
            wait=tenacity.wait_random_exponential(multiplier=2, max=15),
            stop=tenacity.stop_after_delay(AVAILABILITY_RETRY_S),
            sleep=_retry_sleep,
        )
        def attempt():
            response = finder.make_recdotgov_availability_request(campground_id, month)
            if response.ok:
                return response
            raise ConnectionError(f"Bad Data Returned from the RecreationDotGov API: {response.text[:200]}")
        return attempt()
    return request


@dataclass
class _Entry:
    value: Any
    fetched_at: float


class FetchCache:
    """In-memory, per-process cache with per-key single flight."""

    def __init__(self, clock: Callable[[], float] = time.monotonic, wait_cap: float = WAIT_CAP_S):
        self._clock = clock
        self._wait_cap = wait_cap
        self._entries: dict[Hashable, _Entry] = {}
        self._locks: dict[Hashable, threading.Lock] = {}
        self._guard = threading.Lock()

    def _lock_for(self, key: Hashable) -> threading.Lock:
        with self._guard:
            return self._locks.setdefault(key, threading.Lock())

    def get_or_fetch(self, key: Hashable, max_age: float, fetch: Callable[[], Any]) -> tuple[Any, str]:
        """Return (value, status) where status is "hit", "wait" or "miss".

        "wait" means another scan was fetching this key and we used its result.
        If that fetch outlasts the wait cap, we fetch without the lock ("miss").
        """
        lock = self._lock_for(key)
        acquired = lock.acquire(blocking=False)
        waited = not acquired
        if waited:
            acquired = lock.acquire(timeout=self._wait_cap)
        try:
            entry = self._entries.get(key)
            if entry is not None and self._clock() - entry.fetched_at <= max_age:
                return entry.value, ("wait" if waited else "hit")
            value = fetch()  # raises on failure: nothing is cached
            # Writes take the guard too: _prune iterates _entries under it, and
            # another key's write during that iteration would raise
            # "dictionary changed size during iteration".
            with self._guard:
                self._entries[key] = _Entry(value, self._clock())
            self._prune()
            return value, "miss"
        finally:
            if acquired:
                lock.release()

    def _prune(self) -> None:
        horizon = self._clock() - FRESHNESS_CAP_S * 2
        with self._guard:
            for key in [k for k, e in self._entries.items() if e.fetched_at < horizon]:
                del self._entries[key]

    def clear(self) -> None:
        with self._guard:
            self._entries.clear()


DEFAULT_CACHE = FetchCache()


def max_age_for(polling_interval: Any) -> float:
    """How old a shared entry this scan may use."""
    if isinstance(polling_interval, (int, float)) and not isinstance(polling_interval, bool) and polling_interval > 0:
        return min(polling_interval / 2, FRESHNESS_CAP_S)
    return FRESHNESS_CAP_S


def attach(search: Any, *, scan_id: Any, polling_interval: Any, cache: FetchCache | None = None) -> bool:
    """Route a camply search's Recreation.gov fetches through the shared cache.

    Wraps the two fetch methods on this search's own provider instance, so
    nothing global is patched. Returns False (and does nothing) for anything
    that isn't a Recreation.gov provider, e.g. a mocked search in tests, or if
    camply no longer has these methods: the scan then runs unshared.
    """
    finder = getattr(search, "campsite_finder", None)
    if not isinstance(finder, RecreationDotGovBase):
        return False
    store = cache or DEFAULT_CACHE
    provider = type(finder).__name__
    max_age = max_age_for(polling_interval)
    original_availability = getattr(finder, "get_recdotgov_data", None)
    original_metadata = getattr(finder, "paginate_recdotgov_campsites", None)
    if original_availability is None or original_metadata is None:
        logger.warning("Scan %s: camply's fetch methods changed, not sharing Recreation.gov fetches", scan_id)
        return False

    def cached(kind: str, key: tuple, fetch: Callable[[], Any], **fields) -> Any:
        started = time.monotonic()
        value, status = store.get_or_fetch(key, max_age, fetch)
        logger.info(logfmt(
            event=EVENT, provider=provider, kind=kind, cache=status,
            duration_ms=int((time.monotonic() - started) * 1000), scan_id=scan_id, **fields,
        ))
        return copy.deepcopy(value)

    def get_recdotgov_data(campground_id, month):
        month_key = month.strftime("%Y-%m")
        return cached(
            "availability", ("availability", provider, int(campground_id), month_key),
            lambda: original_availability(campground_id=campground_id, month=month),
            campground_id=campground_id, month=month_key,
        )

    def paginate_recdotgov_campsites(facility_id, equipment=None):
        equipment_key = tuple(sorted(equipment)) if equipment else None
        return cached(
            "metadata", ("metadata", provider, int(facility_id), equipment_key),
            lambda: original_metadata(facility_id=facility_id, equipment=equipment),
            campground_id=facility_id,
        )

    # Instance attributes shadow the methods for this search only.
    if callable(getattr(finder, "make_recdotgov_availability_request", None)):
        finder._make_recdotgov_availability_request = _bounded_availability_request(finder)
    finder.get_recdotgov_data = get_recdotgov_data
    finder.paginate_recdotgov_campsites = paginate_recdotgov_campsites
    return True
