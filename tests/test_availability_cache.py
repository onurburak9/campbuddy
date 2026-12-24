"""Shared Recreation.gov fetches across scans (#102).

Two scans watching the same campground and month used to make identical
requests every interval. The cache sits below check_availability, on the
two camply methods that hit Recreation.gov: the month availability fetch and
the per-campground campsite metadata.
"""
import logging
import threading
from datetime import date, timedelta
from types import SimpleNamespace

import pytest
from camply.containers import CampgroundFacility
from camply.providers import RecreationDotGov
from camply.search import SearchRecreationDotGov

from core import availability_cache
from core.availability import check_availability
from core.availability_cache import FRESHNESS_CAP_S, FetchCache

CAMPGROUND = 233683


class FakeClock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


@pytest.fixture(autouse=True)
def fresh_cache(monkeypatch):
    """Each test starts with an empty shared cache on a controllable clock."""
    clock = FakeClock()
    cache = FetchCache(clock=clock)
    monkeypatch.setattr(availability_cache, "DEFAULT_CACHE", cache)
    return SimpleNamespace(cache=cache, clock=clock)


# --------------------------------------------------------------------------
# FetchCache
# --------------------------------------------------------------------------

def test_a_second_request_inside_the_window_is_a_hit(fresh_cache):
    calls = []
    fetch = lambda: calls.append(1) or {"v": 1}
    assert fresh_cache.cache.get_or_fetch("k", 60, fetch) == ({"v": 1}, "miss")
    assert fresh_cache.cache.get_or_fetch("k", 60, fetch) == ({"v": 1}, "hit")
    assert len(calls) == 1


def test_an_entry_older_than_the_requesting_scans_window_is_not_used(fresh_cache):
    calls = []
    fetch = lambda: calls.append(1) or len(calls)
    fresh_cache.cache.get_or_fetch("k", 60, fetch)
    fresh_cache.clock.now += 61
    value, status = fresh_cache.cache.get_or_fetch("k", 60, fetch)
    assert (value, status) == (2, "miss")


def test_each_scan_applies_its_own_freshness(fresh_cache):
    """A 60s scan may reuse a 30s-old entry; a scan that wants 20s may not."""
    fetch = lambda: "data"
    fresh_cache.cache.get_or_fetch("k", 60, fetch)
    fresh_cache.clock.now += 30
    assert fresh_cache.cache.get_or_fetch("k", 60, fetch)[1] == "hit"
    assert fresh_cache.cache.get_or_fetch("k", 20, fetch)[1] == "miss"


def test_failures_are_not_cached_and_the_next_request_retries(fresh_cache):
    attempts = []

    def flaky():
        attempts.append(1)
        if len(attempts) == 1:
            raise RuntimeError("Recreation.gov 503")
        return "ok"

    with pytest.raises(RuntimeError):
        fresh_cache.cache.get_or_fetch("k", 60, flaky)
    assert fresh_cache.cache.get_or_fetch("k", 60, flaky) == ("ok", "miss")
    assert len(attempts) == 2


def test_concurrent_requests_for_one_key_share_a_single_fetch(fresh_cache):
    """APScheduler runs scans on a thread pool; the second waits for the first."""
    started, release = threading.Event(), threading.Event()
    calls = []

    def slow_fetch():
        calls.append(1)
        started.set()
        release.wait(5)
        return "data"

    results = {}
    first = threading.Thread(target=lambda: results.setdefault("a", fresh_cache.cache.get_or_fetch("k", 60, slow_fetch)))
    first.start()
    assert started.wait(5)
    second = threading.Thread(target=lambda: results.setdefault("b", fresh_cache.cache.get_or_fetch("k", 60, slow_fetch)))
    second.start()
    second.join(0.2)
    assert second.is_alive()  # blocked behind the in-flight fetch, not fetching itself
    release.set()
    first.join(5)
    second.join(5)
    assert len(calls) == 1
    assert sorted(status for _, status in results.values()) == ["miss", "wait"]
    assert all(value == "data" for value, _ in results.values())


def test_different_keys_do_not_block_each_other(fresh_cache):
    release = threading.Event()
    blocked = threading.Thread(target=lambda: fresh_cache.cache.get_or_fetch("slow", 60, lambda: release.wait(5)))
    blocked.start()
    try:
        assert fresh_cache.cache.get_or_fetch("fast", 60, lambda: "x") == ("x", "miss")
    finally:
        release.set()
        blocked.join(5)


def test_stale_entries_are_pruned(fresh_cache):
    fresh_cache.cache.get_or_fetch("old", 60, lambda: 1)
    fresh_cache.clock.now += FRESHNESS_CAP_S * 3
    fresh_cache.cache.get_or_fetch("new", 60, lambda: 2)
    assert "old" not in fresh_cache.cache._entries


def test_a_waiter_gives_up_on_a_stuck_fetch_and_gets_its_own_data():
    """camply can back off for minutes inside one fetch; other scans must not
    wait that out. The stuck scan still finishes and releases its lock."""
    cache = FetchCache(wait_cap=0.05)
    started, release = threading.Event(), threading.Event()

    def stuck_fetch():
        started.set()
        release.wait(5)
        return "late"

    results = []
    holder = threading.Thread(target=lambda: results.append(cache.get_or_fetch("k", 60, stuck_fetch)))
    holder.start()
    try:
        assert started.wait(5)
        assert cache.get_or_fetch("k", 60, lambda: "own") == ("own", "miss")
        # The result is shared: the next waiter to give up doesn't fetch again.
        assert cache.get_or_fetch("k", 60, lambda: "again") == ("own", "wait")
        assert holder.is_alive()
    finally:
        release.set()
        holder.join(5)
    assert results == [("late", "miss")]
    assert cache.get_or_fetch("k", 60, lambda: "x") == ("late", "hit")


def test_a_waiter_that_gave_up_and_failed_leaves_the_holders_lock_alone():
    cache = FetchCache(wait_cap=0.05)
    started, release = threading.Event(), threading.Event()
    holder = threading.Thread(
        target=lambda: cache.get_or_fetch("k", 60, lambda: (started.set(), release.wait(5))))
    holder.start()
    try:
        assert started.wait(5)

        def failing():
            raise RuntimeError("Recreation.gov 503")

        with pytest.raises(RuntimeError, match="503"):
            cache.get_or_fetch("k", 60, failing)
        assert cache._locks["k"].locked()
    finally:
        release.set()
        holder.join(5)
    assert not cache._locks["k"].locked()


def test_freshness_is_half_the_interval_up_to_the_cap():
    assert availability_cache.max_age_for(300) == FRESHNESS_CAP_S
    assert availability_cache.max_age_for(120) == FRESHNESS_CAP_S
    assert availability_cache.max_age_for(60) == 30
    assert availability_cache.max_age_for(None) == FRESHNESS_CAP_S


# --------------------------------------------------------------------------
# Through check_availability and the real camply search, with Recreation.gov
# itself mocked at the two methods that make requests.
# --------------------------------------------------------------------------

@pytest.fixture
def recgov(mocker):
    """Count the requests camply makes; Recreation.gov itself is never reached."""
    calls = {"availability": [], "metadata": []}

    def get_recdotgov_data(self, campground_id, month):
        calls["availability"].append((campground_id, month.strftime("%Y-%m")))
        return {"campsites": {}}

    def paginate_recdotgov_campsites(self, facility_id, equipment=None):
        calls["metadata"].append(facility_id)
        return []

    mocker.patch.object(RecreationDotGov, "get_recdotgov_data", get_recdotgov_data)
    mocker.patch.object(RecreationDotGov, "paginate_recdotgov_campsites", paginate_recdotgov_campsites)
    mocker.patch.object(
        SearchRecreationDotGov, "_get_campgrounds_by_campground_id",
        return_value=[CampgroundFacility(facility_name="Acorn", recreation_area="New Hogan",
                                         facility_id=CAMPGROUND, recreation_area_id=476)],
    )
    return calls


def one_month_window():
    """A window inside a single calendar month, a month ahead."""
    first = (date.today().replace(day=1) + timedelta(days=40)).replace(day=1)
    return [{"start_date": (first + timedelta(days=4)).isoformat(),
             "end_date": (first + timedelta(days=7)).isoformat()}]


def scan(scan_id, **overrides):
    base = dict(
        id=scan_id, provider="RecreationDotGov", rec_area_ids=None, campground_ids=[CAMPGROUND],
        campsite_ids=None, search_windows=one_month_window(), nights=1, weekends_only=False,
        days_of_week=None, equipment_types=None, polling_interval=300,
    )
    base.update(overrides)
    return SimpleNamespace(**base)


def test_two_scans_for_the_same_campground_and_month_make_one_request_each_kind(recgov):
    check_availability(scan(1))
    check_availability(scan(2, nights=2, campsite_ids=None))
    assert len(recgov["availability"]) == 1
    assert len(recgov["metadata"]) == 1


def test_a_single_scan_behaves_exactly_as_before(recgov):
    assert check_availability(scan(1)) == []
    assert len(recgov["availability"]) == 1
    assert len(recgov["metadata"]) == 1


def test_a_scan_after_the_freshness_window_fetches_again(recgov, fresh_cache):
    check_availability(scan(1))
    fresh_cache.clock.now += FRESHNESS_CAP_S + 1
    check_availability(scan(2))
    assert len(recgov["availability"]) == 2
    assert len(recgov["metadata"]) == 2


def test_a_lone_60s_scan_fetches_on_every_run(recgov, fresh_cache):
    """A fetch that ends 2s into the run is 58s old at the next one. Reusing it
    would make a 1-minute scan check every 2 minutes."""
    start = fresh_cache.clock.now
    for run in range(3):
        fresh_cache.clock.now = start + run * 60 + (2 if run == 0 else 0)
        check_availability(scan(1, polling_interval=60))
    assert len(recgov["availability"]) == 3
    assert len(recgov["metadata"]) == 3


def test_different_campgrounds_are_not_shared(recgov, mocker):
    check_availability(scan(1))
    mocker.patch.object(
        SearchRecreationDotGov, "_get_campgrounds_by_campground_id",
        return_value=[CampgroundFacility(facility_name="Other", recreation_area="X",
                                         facility_id=999, recreation_area_id=1)],
    )
    check_availability(scan(2, campground_ids=[999]))
    assert [c for c, _ in recgov["availability"]] == [CAMPGROUND, 999]


def test_each_scan_gets_its_own_copy_of_the_availability(recgov, mocker):
    """camply may process the dict in place; one scan must not see another's edits."""
    seen = []

    def spy(self, availability, **kwargs):
        seen.append(availability)
        availability["campsites"]["mutated"] = True
        return []

    mocker.patch.object(RecreationDotGov, "process_campsite_availability", spy)
    check_availability(scan(1))
    check_availability(scan(2))
    assert seen[0] is not seen[1]
    # The first scan's edit never reached the cache: the second scan starts clean.
    assert seen[1]["campsites"] == {"mutated": True}


def test_each_fetch_is_logged_as_a_structured_event(recgov, caplog):
    caplog.set_level(logging.INFO, logger="core.availability_cache")
    check_availability(scan(1))
    check_availability(scan(2))
    lines = [r.getMessage() for r in caplog.records if "event=availability_fetch" in r.getMessage()]
    assert any("kind=availability" in l and "cache=miss" in l and "scan_id=1" in l for l in lines)
    assert any("kind=availability" in l and "cache=hit" in l and "scan_id=2" in l for l in lines)
    assert any("kind=metadata" in l and "cache=hit" in l for l in lines)
    for l in lines:
        assert f"campground_id={CAMPGROUND}" in l and "provider=RecreationDotGov" in l and "duration_ms=" in l


def test_a_mocked_provider_is_left_alone(mocker):
    """The existing availability tests swap in a MagicMock provider class."""
    from unittest.mock import MagicMock
    from core.availability_cache import attach
    assert attach(MagicMock(), scan_id=1, polling_interval=300) is False


def test_a_renamed_camply_method_turns_sharing_off_instead_of_failing_the_scan(mocker, caplog):
    finder = RecreationDotGov()
    mocker.patch.object(RecreationDotGov, "get_recdotgov_data", None)
    search = SimpleNamespace(campsite_finder=finder)
    assert availability_cache.attach(search, scan_id=1, polling_interval=300) is False
    assert "not sharing" in caplog.text
    assert "paginate_recdotgov_campsites" not in vars(finder)


def test_a_write_during_pruning_waits_instead_of_breaking_the_iteration():
    """_prune iterates the entries under the guard. A write for another key
    from another scan's thread used to land mid-iteration and raise
    "dictionary changed size during iteration", losing a good fetch."""
    import threading as _threading
    from core.availability_cache import FetchCache

    clock = {"t": 0.0}
    cache = FetchCache(clock=lambda: clock["t"])
    cache.get_or_fetch(("availability", 1, "2027-01"), 60, lambda: "a")
    cache.get_or_fetch(("availability", 2, "2027-01"), 60, lambda: "b")

    mid_iteration = _threading.Event()
    real_entries = cache._entries

    class PausingDict(dict):
        def items(self):
            for n, kv in enumerate(dict.items(self)):
                yield kv
                if n == 0:
                    mid_iteration.set()
                    _threading.Event().wait(0.3)  # hold the iteration open

    cache._entries = PausingDict(real_entries)
    clock["t"] = 1000.0  # everything is stale, so _prune walks all entries
    errors = []

    def slow_fetch():
        # The fetch is already in flight (past the lock lookup) when another
        # scan starts pruning; its result lands mid-iteration.
        mid_iteration.wait(2)
        return "c"

    fetch_started = _threading.Event()

    def writer():
        fetch_started.set()
        cache.get_or_fetch(("availability", 3, "2027-01"), 60, slow_fetch)

    t = _threading.Thread(target=writer)
    t.start()
    fetch_started.wait(2)
    _threading.Event().wait(0.05)  # let the writer get into its fetch
    try:
        cache._prune()
    except RuntimeError as e:
        errors.append(e)
    t.join(5)
    assert errors == []
    assert cache.get_or_fetch(("availability", 3, "2027-01"), 60, lambda: "x")[0] == "c"


def test_recreation_gov_errors_end_the_fetch_within_the_retry_budget(mocker, fresh_cache):
    """camply alone retries a failing availability fetch for up to 100 minutes (#152)."""
    import time
    finder = RecreationDotGov()
    bad = SimpleNamespace(ok=False, text="Service Unavailable")
    request = mocker.patch.object(RecreationDotGov, "make_recdotgov_availability_request", return_value=bad)
    mocker.patch.object(availability_cache, "AVAILABILITY_RETRY_S", 0.2)
    mocker.patch.object(availability_cache, "_retry_sleep", lambda _s: None)
    assert availability_cache.attach(SimpleNamespace(campsite_finder=finder), scan_id=1, polling_interval=300)
    started = time.monotonic()
    with pytest.raises(RuntimeError, match="RecreationDotGov"):
        finder.get_recdotgov_data(campground_id=CAMPGROUND, month=date(2027, 1, 1))
    assert time.monotonic() - started < 2
    assert request.call_count >= 2


def test_a_recovered_fetch_returns_the_data(mocker, fresh_cache):
    finder = RecreationDotGov()
    responses = iter([SimpleNamespace(ok=False, text="busy"), SimpleNamespace(ok=True, content=b'{"campsites": {}}')])
    mocker.patch.object(RecreationDotGov, "make_recdotgov_availability_request", side_effect=lambda *a, **k: next(responses))
    mocker.patch.object(availability_cache, "_retry_sleep", lambda _s: None)
    availability_cache.attach(SimpleNamespace(campsite_finder=finder), scan_id=1, polling_interval=300)
    assert finder.get_recdotgov_data(campground_id=CAMPGROUND, month=date(2027, 1, 1)) == {"campsites": {}}
