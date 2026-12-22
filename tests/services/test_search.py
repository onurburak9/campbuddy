import pytest
from unittest.mock import MagicMock
from core.services import search
from core.services.exceptions import UpstreamError
from core.services.ridb_assets import AssetsSearchError


@pytest.fixture(autouse=True)
def clear_caches():
    search.search_recreation_areas.cache_clear()
    search._search_campgrounds_cached.cache_clear()
    search._list_campsites_cached.cache_clear()
    search._coverage_for_area.cache_clear()
    yield


@pytest.fixture
def mock_provider(mocker):
    provider = MagicMock()
    mocker.patch("core.services.search._get_provider", return_value=provider)
    return provider


def test_search_recreation_areas_uses_assets_search(mocker, mock_provider):
    assets_mock = mocker.patch("core.services.search.search_assets", return_value=[
        {"id": "2991", "name": "Yosemite National Park", "type": "Rec Area"},
    ])
    resolve_mock = mocker.patch(
        "core.services.search.resolve_recreation_areas",
        return_value=[{"id": 2991, "name": "Yosemite National Park", "state": "CA", "type": "National Park Service"}],
    )
    results = search.search_recreation_areas("Yosemite")
    assets_mock.assert_called_once_with("Yosemite", "recarea")
    resolve_mock.assert_called_once_with([2991])
    assert results == [{"id": 2991, "name": "Yosemite National Park", "state": "CA", "type": "National Park Service"}]


def test_search_recreation_areas_skips_non_numeric_asset_ids(mocker, mock_provider):
    mocker.patch("core.services.search.search_assets", return_value=[
        {"id": "AP26168", "name": "Some Activity Pass", "type": "Activity Pass"},
        {"id": "2991", "name": "Yosemite National Park", "type": "Rec Area"},
    ])
    resolve_mock = mocker.patch("core.services.search.resolve_recreation_areas", return_value=[])
    search.search_recreation_areas("Yosemite")
    resolve_mock.assert_called_once_with([2991])


def test_search_recreation_areas_caches_by_query(mocker, mock_provider):
    assets_mock = mocker.patch(
        "core.services.search.search_assets",
        return_value=[{"id": "2991", "name": "Yosemite National Park", "type": "Rec Area"}],
    )
    mocker.patch("core.services.search.resolve_recreation_areas", return_value=[])
    search.search_recreation_areas("Yosemite")
    search.search_recreation_areas("Yosemite")
    assert assets_mock.call_count == 1


def test_search_recreation_areas_falls_back_when_assets_unavailable(mocker, mock_provider):
    mocker.patch("core.services.search.search_assets", side_effect=AssetsSearchError("RIDB assets down"))
    mock_provider.find_recreation_areas.return_value = [
        {"RecAreaID": 2991, "RecAreaName": "Yosemite National Park", "RECAREAADDRESS": [{"AddressStateCode": "CA"}]},
    ]
    results = search.search_recreation_areas("Yosemite")
    assert results == [{"id": 2991, "name": "Yosemite National Park", "state": "CA", "type": None}]
    mock_provider.find_recreation_areas.assert_called_once_with(search_string="Yosemite")


def test_search_recreation_areas_fallback_skips_malformed_items(mocker, mock_provider):
    mocker.patch("core.services.search.search_assets", side_effect=AssetsSearchError("RIDB assets down"))
    mock_provider.find_recreation_areas.return_value = [
        {"RecAreaID": 2991, "RecAreaName": "Yosemite National Park", "RECAREAADDRESS": [{"AddressStateCode": "CA"}]},
        {"missing": "required fields"},
    ]
    results = search.search_recreation_areas("Yosemite")
    assert len(results) == 1


def test_search_recreation_areas_fallback_wraps_upstream_failure(mocker, mock_provider):
    mocker.patch("core.services.search.search_assets", side_effect=AssetsSearchError("RIDB assets down"))
    mock_provider.find_recreation_areas.side_effect = ConnectionError("RIDB is down")
    with pytest.raises(UpstreamError):
        search.search_recreation_areas("Yosemite-fail")


def test_resolve_recreation_areas_normalizes_results(mock_provider):
    mock_provider.get_ridb_data.return_value = {
        "RecAreaID": 2991, "RecAreaName": "Yosemite National Park",
        "RECAREAADDRESS": [{"AddressStateCode": "CA"}],
        "ORGANIZATION": [{"OrgName": "National Park Service"}],
    }
    results = search.resolve_recreation_areas([2991])
    assert results == [{"id": 2991, "name": "Yosemite National Park", "state": "CA", "type": "National Park Service"}]
    mock_provider.get_ridb_data.assert_called_once_with(path="recareas/2991", params={"full": True})


def test_resolve_recreation_areas_skips_failed_ids(mock_provider):
    mock_provider.get_ridb_data.side_effect = [
        {"RecAreaID": 1, "RecAreaName": "Area One", "RECAREAADDRESS": [{"AddressStateCode": "CA"}]},
        ConnectionError("not found"),
    ]
    results = search.resolve_recreation_areas([1, 999])
    assert results == [{"id": 1, "name": "Area One", "state": "CA", "type": None}]


def make_facility(**overrides):
    facility = MagicMock()
    facility.facility_id = overrides.get("facility_id", 232447)
    facility.facility_name = overrides.get("facility_name", "Upper Pines")
    facility.recreation_area = overrides.get("recreation_area", "Yosemite National Park")
    facility.recreation_area_id = overrides.get("recreation_area_id", 2991)
    return facility


def test_search_campgrounds_filters_to_campground_type(mocker, mock_provider):
    assets_mock = mocker.patch("core.services.search.search_assets", return_value=[
        {"id": "232447", "name": "Upper Pines Campground", "type": "Campground"},
        {"id": "245093", "name": "Boardstand /Military Road", "type": "Facility"},
    ])
    resolve_mock = mocker.patch(
        "core.services.search.resolve_campgrounds",
        return_value=[{
            "id": 232447, "name": "Upper Pines",
            "recreation_area": "Yosemite National Park", "recreation_area_id": 2991,
        }],
    )
    results = search.search_campgrounds("Upper Pines", None)
    assets_mock.assert_called_once_with("Upper Pines", "facility")
    resolve_mock.assert_called_once_with([232447])
    assert results == [{
        "id": 232447, "name": "Upper Pines",
        "recreation_area": "Yosemite National Park", "recreation_area_id": 2991,
    }]


def test_search_campgrounds_with_empty_rec_area_ids_uses_assets_search(mocker, mock_provider):
    assets_mock = mocker.patch("core.services.search.search_assets", return_value=[
        {"id": "232447", "name": "Upper Pines Campground", "type": "Campground"},
    ])
    resolve_mock = mocker.patch("core.services.search.resolve_campgrounds", return_value=[])
    search.search_campgrounds(None, [])
    assets_mock.assert_called_once_with(None, "facility")
    resolve_mock.assert_called_once_with([232447])
    mock_provider.find_campgrounds.assert_not_called()


def test_search_campgrounds_by_rec_area_ignores_query(mock_provider):
    mock_provider.find_campgrounds.return_value = [make_facility()]
    search.search_campgrounds("ignored text", [2991])
    mock_provider.find_campgrounds.assert_called_once_with(rec_area_id=[2991])


def test_search_campgrounds_caches_by_query_and_rec_area_ids(mock_provider):
    mock_provider.find_campgrounds.return_value = [make_facility()]
    search.search_campgrounds(None, [2991, 2992])
    search.search_campgrounds(None, [2992, 2991])  # same set, different order
    assert mock_provider.find_campgrounds.call_count == 1


def test_search_campgrounds_falls_back_when_assets_unavailable(mocker, mock_provider):
    mocker.patch("core.services.search.search_assets", side_effect=AssetsSearchError("down"))
    mock_provider.find_campgrounds.return_value = [make_facility()]
    results = search.search_campgrounds("Upper Pines", None)
    assert results == [{
        "id": 232447, "name": "Upper Pines",
        "recreation_area": "Yosemite National Park", "recreation_area_id": 2991,
        "latitude": None, "longitude": None,
    }]
    mock_provider.find_campgrounds.assert_called_once_with(search_string="Upper Pines")


def test_search_campgrounds_fallback_wraps_upstream_failure(mocker, mock_provider):
    mocker.patch("core.services.search.search_assets", side_effect=AssetsSearchError("down"))
    mock_provider.find_campgrounds.side_effect = ConnectionError("RIDB is down")
    with pytest.raises(UpstreamError):
        search.search_campgrounds("fail-query", None)


def raw_facility(facility_id):
    """One real RIDB facility record, as GET /facilities/:id returns it."""
    return next(f for f in load_facilities(1076) if str(f["FacilityID"]) == str(facility_id))


def test_resolve_campgrounds_includes_coordinates(mock_provider):
    facility = raw_facility(118995)
    mock_provider.get_ridb_data.return_value = facility
    [result] = search.resolve_campgrounds([118995])
    assert int(result["id"]) == 118995
    assert result["name"] == facility["FacilityName"].title()
    assert result["recreation_area"].startswith("Stanislaus National Forest")
    assert int(result["recreation_area_id"]) == 1076
    assert result["latitude"] == facility["FacilityLatitude"]
    assert result["longitude"] == facility["FacilityLongitude"]
    mock_provider.get_ridb_data.assert_called_once_with(path="facilities/118995", params={"full": True})


def test_resolve_campgrounds_skips_one_that_cannot_be_booked(mock_provider):
    mock_provider.get_ridb_data.return_value = raw_facility(245558)
    assert search.resolve_campgrounds([245558]) == []


def test_resolve_campgrounds_skips_failed_ids(mock_provider):
    mock_provider.get_ridb_data.side_effect = [raw_facility(118995), ConnectionError("not found")]
    results = search.resolve_campgrounds([118995, 999])
    assert [int(r["id"]) for r in results] == [118995]


@pytest.mark.parametrize("lat,lon,expected", [
    (37.7361, -119.5625, (37.7361, -119.5625)),
    ("37.7361", "-119.5625", (37.7361, -119.5625)),
    (0, 0, (None, None)),
    (37.7, 0, (None, None)),
    (0, -119.5, (None, None)),
    (None, None, (None, None)),
    ("", "x", (None, None)),
    (95.0, -119.5, (None, None)),
    (37.7, -200.0, (None, None)),
    (float("nan"), -119.5, (None, None)),
])
def test_coordinates(lat, lon, expected):
    assert search._coordinates({"FacilityLatitude": lat, "FacilityLongitude": lon}) == expected


def make_campsite(**overrides):
    site = MagicMock()
    site.campsite_id = overrides.get("campsite_id", 12345)
    site.name = overrides.get("name", "Site A1")
    site.loop = overrides.get("loop", "Loop A")
    return site


def test_list_campsites_normalizes_results(mock_provider):
    mock_provider.paginate_recdotgov_campsites.return_value = [make_campsite()]
    results = search.list_campsites([232447])
    assert results == [{"id": 12345, "name": "Site A1", "loop": "Loop A", "campground_id": 232447}]
    mock_provider.paginate_recdotgov_campsites.assert_called_once_with(facility_id=232447)


def test_list_campsites_flattens_multiple_campgrounds(mock_provider):
    mock_provider.paginate_recdotgov_campsites.side_effect = [
        [make_campsite(campsite_id=1)],
        [make_campsite(campsite_id=2)],
    ]
    results = search.list_campsites([111, 222])
    assert [r["id"] for r in results] == [1, 2]


def test_list_campsites_caches_by_campground_ids(mock_provider):
    mock_provider.paginate_recdotgov_campsites.return_value = [make_campsite()]
    search.list_campsites([232447])
    search.list_campsites([232447])
    assert mock_provider.paginate_recdotgov_campsites.call_count == 1


def test_list_campsites_wraps_upstream_failure(mock_provider):
    mock_provider.paginate_recdotgov_campsites.side_effect = ConnectionError("RIDB is down")
    with pytest.raises(UpstreamError):
        search.list_campsites([999])


def test_resolve_campsites_normalizes_results(mock_provider):
    response = MagicMock(CampsiteID=12345, CampsiteName="Site A1", Loop="Loop A", FacilityID=232447)
    mock_provider.get_campsite_by_id.return_value = response
    results = search.resolve_campsites([12345])
    assert results == [{"id": 12345, "name": "Site A1", "loop": "Loop A", "campground_id": 232447}]
    mock_provider.get_campsite_by_id.assert_called_once_with(campsite_id=12345)


def test_resolve_campsites_skips_failed_ids(mock_provider):
    found = MagicMock(CampsiteID=1, CampsiteName="Found", Loop="Loop A", FacilityID=111)
    mock_provider.get_campsite_by_id.side_effect = [found, Exception("not found")]
    results = search.resolve_campsites([1, 999])
    assert len(results) == 1
    assert results[0]["id"] == 1


# --- Recreation Area coverage -------------------------------------------------
# Fixtures are trimmed recordings of RIDB /recareas/{id}/facilities?full=true
# (30 Nov 2026). Coverage must split them with camply's own filter, so these
# tests mock only the fetch and let the real camply classmethods run.

import json
from pathlib import Path

FIXTURES = Path(__file__).resolve().parent.parent / "fixtures"


def load_facilities(rec_area_id):
    return json.loads((FIXTURES / f"ridb_recarea_{rec_area_id}_facilities.json").read_text())


@pytest.fixture
def ridb_fixture(mock_provider):
    def fetch(path, params):
        rec_area_id = int(path.split("/")[1])
        return load_facilities(rec_area_id)
    mock_provider._ridb_get_paginate.side_effect = fetch
    return mock_provider


def test_coverage_splits_stanislaus_like_camply(ridb_fixture):
    [area] = search.recreation_area_coverage([1076])
    covered_ids = {c["id"] for c in area["covered"]}
    not_monitored_ids = {c["id"] for c in area["not_monitored"]}

    assert area["rec_area_id"] == 1076
    assert len(area["covered"]) == 21
    assert len(area["not_monitored"]) == 25
    assert 118995 in covered_ids            # Pinecrest Day Use Area: passes camply's filter, so it is polled
    assert 245558 in not_monitored_ids      # Dardanelle: first-come-first-served
    assert covered_ids.isdisjoint(not_monitored_ids)


def test_coverage_drops_rows_with_no_location(ridb_fixture):
    [area] = search.recreation_area_coverage([1076])
    listed = {c["id"] for c in area["covered"] + area["not_monitored"]}
    # Umbrella rows such as "Mi Wok Ranger District Campgrounds" have latitude 0.
    assert {245543, 245562, 251777}.isdisjoint(listed)


def test_coverage_includes_coordinates(ridb_fixture):
    [area] = search.recreation_area_coverage([1076])
    raw = {int(f["FacilityID"]): f for f in load_facilities(1076) if str(f["FacilityID"]).isdigit()}
    for c in area["covered"] + area["not_monitored"]:
        assert (c["latitude"], c["longitude"]) == search._coordinates(raw[c["id"]])
    assert any(c["latitude"] is not None for c in area["not_monitored"])
    assert any(c["latitude"] is None for c in area["covered"])  # New Spicer Meadows has no location


def test_coverage_covered_matches_camply_expansion(ridb_fixture):
    from camply import RecreationDotGov
    raw = load_facilities(1073)
    expected = {
        int(RecreationDotGov.process_facilities_responses(facility=f)[1].facility_id)
        for f in RecreationDotGov._filter_facilities_responses(responses=raw)
    }
    [area] = search.recreation_area_coverage([1073])
    assert {c["id"] for c in area["covered"]} == expected
    assert len(area["covered"]) == 51
    assert len(area["not_monitored"]) == 10


def test_coverage_reports_why_a_campground_is_not_monitored(ridb_fixture):
    [area] = search.recreation_area_coverage([1076])
    assert {c["reason"] for c in area["not_monitored"]} == {"not_reservable"}


def test_coverage_lists_are_sorted_by_name(ridb_fixture):
    [area] = search.recreation_area_coverage([1076])
    for key in ("covered", "not_monitored"):
        names = [c["name"] for c in area[key]]
        assert names == sorted(names, key=str.lower)


def test_coverage_returns_one_entry_per_unique_area_in_request_order(ridb_fixture):
    result = search.recreation_area_coverage([1073, 1076, 1073])
    assert [a["rec_area_id"] for a in result] == [1073, 1076]


def test_coverage_fetches_each_area_with_fresh_params(ridb_fixture):
    search.recreation_area_coverage([1076, 1073])
    calls = ridb_fixture._ridb_get_paginate.call_args_list
    assert [c.kwargs["path"] for c in calls] == ["recareas/1076/facilities", "recareas/1073/facilities"]
    assert all(c.kwargs["params"] == {"full": "true"} for c in calls)
    assert calls[0].kwargs["params"] is not calls[1].kwargs["params"]


def test_coverage_is_cached_per_area(ridb_fixture):
    search.recreation_area_coverage([1076])
    search.recreation_area_coverage([1076, 1073])
    assert ridb_fixture._ridb_get_paginate.call_count == 2


def test_coverage_cache_expires_after_a_day(mocker, ridb_fixture):
    clock = mocker.patch("core.services.search.time.time", return_value=1_000_000.0)
    search.recreation_area_coverage([1076])
    clock.return_value = 1_000_000.0 + search.SEARCH_CACHE_TTL_SECONDS
    search.recreation_area_coverage([1076])
    assert ridb_fixture._ridb_get_paginate.call_count == 2


def test_coverage_wraps_upstream_failure(mock_provider):
    mock_provider._ridb_get_paginate.side_effect = ConnectionError("RIDB is down")
    with pytest.raises(UpstreamError):
        search.recreation_area_coverage([1076])


def test_coverage_skips_rows_with_non_numeric_ids(mock_provider):
    rows = load_facilities(1076) + [{
        "FacilityID": "TP2648", "FacilityName": "Odd Row", "FacilityTypeDescription": "Campground",
        "Enabled": True, "Reservable": False, "FacilityLatitude": 38.0, "FacilityLongitude": -120.0,
        "ParentRecAreaID": 1076, "FACILITYADDRESS": [], "RECAREA": [], "ORGANIZATION": [],
    }]
    mock_provider._ridb_get_paginate.return_value = rows
    [area] = search.recreation_area_coverage([1076])
    assert len(area["not_monitored"]) == 25


def test_search_campgrounds_cache_expires_after_a_day(mocker, mock_provider):
    mock_provider.find_campgrounds.return_value = [make_facility()]
    clock = mocker.patch("core.services.search.time.time", return_value=1_000_000.0)
    search.search_campgrounds(None, [2991])
    clock.return_value = 1_000_000.0 + search.SEARCH_CACHE_TTL_SECONDS
    search.search_campgrounds(None, [2991])
    assert mock_provider.find_campgrounds.call_count == 2
