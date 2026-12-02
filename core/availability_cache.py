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
- A scan only uses an entry younger than its own polling interval, capped at
  FRESHNESS_CAP_S (the shortest interval a scan can have). A 1-minute scan never
  sees data older than a minute.
- Single flight: the first scan to miss fetches; concurrent scans wanting the
  same key wait for that result instead of fetching too (APScheduler runs scans
  on a thread pool).
- Failures are never cached; the next scan fetches again.
- Each scan gets its own copy, so in-place processing can't leak between scans.

Filtering (campsites, nights, days, equipment, day use) still happens per scan.
See docs/adr/009-share-recreation-gov-fetches.md.
"""
import copy
import logging
import threading
import time
from dataclasses import dataclass
from typing import Any, Callable, Hashable

from camply.providers.recreation_dot_gov.recdotgov_provider import RecreationDotGovBase

from core.events import logfmt

logger = logging.getLogger(__name__)

EVENT = "availability_fetch"
# The shortest polling interval a scan can have (ScanCreate: polling_interval >= 60).
FRESHNESS_CAP_S = 60.0


@dataclass
class _Entry:
    value: Any
    fetched_at: float


class FetchCache:
    """In-memory, per-process cache with per-key single flight."""

    def __init__(self, clock: Callable[[], float] = time.monotonic):
        self._clock = clock
        self._entries: dict[Hashable, _Entry] = {}
        self._locks: dict[Hashable, threading.Lock] = {}
        self._guard = threading.Lock()

    def _lock_for(self, key: Hashable) -> threading.Lock:
        with self._guard:
            return self._locks.setdefault(key, threading.Lock())

    def get_or_fetch(self, key: Hashable, max_age: float, fetch: Callable[[], Any]) -> tuple[Any, str]:
        """Return (value, status) where status is "hit", "wait" or "miss".

        "wait" means another scan was fetching this key and we used its result.
        """
        lock = self._lock_for(key)
        waited = not lock.acquire(blocking=False)
        if waited:
            lock.acquire()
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
        return min(float(polling_interval), FRESHNESS_CAP_S)
    return FRESHNESS_CAP_S


def attach(search: Any, *, scan_id: Any, polling_interval: Any, cache: FetchCache | None = None) -> bool:
    """Route a camply search's Recreation.gov fetches through the shared cache.

    Wraps the two fetch methods on this search's own provider instance, so
    nothing global is patched. Returns False (and does nothing) for anything
    that isn't a Recreation.gov provider, e.g. a mocked search in tests.
    """
    finder = getattr(search, "campsite_finder", None)
    if not isinstance(finder, RecreationDotGovBase):
        return False
    store = cache or DEFAULT_CACHE
    provider = type(finder).__name__
    max_age = max_age_for(polling_interval)
    original_availability = finder.get_recdotgov_data
    original_metadata = finder.paginate_recdotgov_campsites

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
    finder.get_recdotgov_data = get_recdotgov_data
    finder.paginate_recdotgov_campsites = paginate_recdotgov_campsites
    return True
