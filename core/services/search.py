import logging
import math
import time
from functools import lru_cache
from typing import Optional

from camply import RecreationDotGov
from camply.config import RIDBConfig
from camply.containers.api_responses import RecreationAreaResponse

from config.settings import get_settings
from core.services.exceptions import UpstreamError
from core.services.ridb_assets import AssetsSearchError, search_assets

logger = logging.getLogger(__name__)

# lru_cache never expires on its own, so a long-running API process would keep
# serving campground lists from whenever it started. Cached lookups that can
# drift (campgrounds by area, area coverage) take the current cache epoch as an
# extra key, so entries go stale after this long.
SEARCH_CACHE_TTL_SECONDS = 24 * 60 * 60


def _cache_epoch() -> int:
    return int(time.time() // SEARCH_CACHE_TTL_SECONDS)


@lru_cache(maxsize=1)
def _get_provider() -> RecreationDotGov:
    settings = get_settings()
    return RecreationDotGov(api_key=settings.ridb_api_key or None)


def _normalize_recreation_area(response: RecreationAreaResponse, raw: dict) -> dict:
    state = response.RECAREAADDRESS[0].AddressStateCode if response.RECAREAADDRESS else None
    # Managing agency (e.g. "National Park Service", "US Army Corps of Engineers") is the
    # closest RIDB gets to a "type" for a rec area — it isn't modeled by camply's
    # RecreationAreaResponse, so it's read straight off the raw RIDB payload.
    orgs = raw.get("ORGANIZATION") or []
    org_type = orgs[0].get("OrgName") if orgs else None
    return {"id": response.RecAreaID, "name": response.RecAreaName, "state": state, "type": org_type}


def _extract_asset_ids(assets: list, expected_type: Optional[str] = None) -> list:
    ids = []
    for item in assets:
        if expected_type and item.get("type") != expected_type:
            continue
        try:
            ids.append(int(item["id"]))
        except (KeyError, ValueError, TypeError):
            continue
    return ids


@lru_cache(maxsize=128)
def search_recreation_areas(query: str) -> list:
    try:
        assets = search_assets(query, "recarea")
    except AssetsSearchError as e:
        logger.warning("RIDB assets search unavailable (%s), falling back to recareas query search", e)
        return _search_recreation_areas_fallback(query)
    asset_ids = _extract_asset_ids(assets)
    if assets and not asset_ids:
        logger.warning("RIDB assets search returned %d item(s) but none had extractable ids for query %r", len(assets), query)
    return resolve_recreation_areas(asset_ids)


def _search_recreation_areas_fallback(query: str) -> list:
    provider = _get_provider()
    try:
        raw = provider.find_recreation_areas(search_string=query)
    except Exception as e:
        raise UpstreamError(str(e)) from e
    results = []
    for item in raw:
        try:
            results.append(_normalize_recreation_area(RecreationAreaResponse(**item), item))
        except Exception:
            continue
    return results


def resolve_recreation_areas(ids: list) -> list:
    provider = _get_provider()
    results = []
    for rec_area_id in ids:
        try:
            data = provider.get_ridb_data(
                path=f"{RIDBConfig.REC_AREA_API_PATH}/{rec_area_id}",
                params={"full": True},
            )
            results.append(_normalize_recreation_area(RecreationAreaResponse(**data), data))
        except Exception:
            continue
    return results


def _coordinates(facility: dict) -> tuple[Optional[float], Optional[float]]:
    """A RIDB facility's (latitude, longitude), or (None, None) if it has none.

    RIDB sends 0 for "unknown", so a zero in either one means no location.
    """
    try:
        latitude = float(facility.get("FacilityLatitude") or 0)
        longitude = float(facility.get("FacilityLongitude") or 0)
    except (TypeError, ValueError):
        return None, None
    if not (math.isfinite(latitude) and math.isfinite(longitude)):
        return None, None
    if latitude == 0 or longitude == 0 or abs(latitude) > 90 or abs(longitude) > 180:
        return None, None
    return latitude, longitude


def _normalize_campground(facility, raw: Optional[dict] = None) -> dict:
    # camply's CampgroundFacility has a coordinates field but never fills it,
    # so the location comes from the raw RIDB record when the caller has it.
    latitude, longitude = _coordinates(raw or {})
    return {
        "id": facility.facility_id,
        "name": facility.facility_name,
        "recreation_area": facility.recreation_area,
        "recreation_area_id": facility.recreation_area_id,
        "latitude": latitude,
        "longitude": longitude,
    }


def search_campgrounds(query: Optional[str], rec_area_ids: Optional[list] = None) -> list:
    key = tuple(sorted(rec_area_ids)) if rec_area_ids else None
    return _search_campgrounds_cached(query, key, _cache_epoch())


@lru_cache(maxsize=128)
def _search_campgrounds_cached(query, rec_area_ids, _epoch=None):
    if rec_area_ids:
        return _search_campgrounds_by_rec_area(rec_area_ids)
    try:
        assets = search_assets(query, "facility")
    except AssetsSearchError as e:
        logger.warning("RIDB assets search unavailable (%s), falling back to facilities query search", e)
        return _search_campgrounds_fallback(query)
    asset_ids = _extract_asset_ids(assets, expected_type="Campground")
    if assets and not asset_ids:
        logger.warning("RIDB assets search returned %d item(s) but none had extractable Campground ids for query %r", len(assets), query)
    return resolve_campgrounds(asset_ids)


def _search_campgrounds_by_rec_area(rec_area_ids) -> list:
    provider = _get_provider()
    try:
        facilities = provider.find_campgrounds(rec_area_id=list(rec_area_ids))
    except Exception as e:
        raise UpstreamError(str(e)) from e
    return [_normalize_campground(f) for f in facilities]


def _search_campgrounds_fallback(query) -> list:
    provider = _get_provider()
    try:
        facilities = provider.find_campgrounds(search_string=query)
    except Exception as e:
        raise UpstreamError(str(e)) from e
    return [_normalize_campground(f) for f in facilities]


def resolve_campgrounds(ids: list) -> list:
    provider = _get_provider()
    results = []
    for campground_id in ids:
        # The same request and filter as camply's find_campgrounds(campground_id=...),
        # which drops the raw record and its coordinates.
        try:
            raw = provider.get_ridb_data(
                path=f"{RIDBConfig.FACILITIES_API_PATH}/{campground_id}",
                params={"full": True},
            )
            if not RecreationDotGov._filter_facilities_responses(responses=[raw]):
                continue
            _, campground = RecreationDotGov.process_facilities_responses(facility=raw)
        except Exception:
            continue
        if campground is not None:
            results.append(_normalize_campground(campground, raw))
    return results


def recreation_area_coverage(rec_area_ids: list) -> list:
    """What a scan targeting each Recreation Area will poll, and what it won't.

    camply expands a Recreation Area by fetching RIDB's facilities for it and
    keeping only enabled, reservable Campgrounds. This runs that same fetch
    through camply's own filter, so "covered" can't drift from what a scan
    polls, and also returns the Campground rows the filter drops.
    """
    epoch = _cache_epoch()
    return [_coverage_for_area(int(rec_area_id), epoch) for rec_area_id in dict.fromkeys(rec_area_ids)]


def _has_location(facility: dict) -> bool:
    # RIDB umbrella rows such as "Mi Wok Ranger District Campgrounds" are typed
    # Campground but aren't places: they carry no coordinates.
    for key in ("FacilityLatitude", "FacilityLongitude"):
        try:
            if float(facility.get(key) or 0) != 0:
                return True
        except (TypeError, ValueError):
            continue
    return False


def _by_name(items: list) -> list:
    return sorted(items, key=lambda item: item["name"].lower())


@lru_cache(maxsize=256)
def _coverage_for_area(rec_area_id: int, _epoch=None) -> dict:
    provider = _get_provider()
    path = f"{RIDBConfig.REC_AREA_API_PATH}/{rec_area_id}/{RIDBConfig.FACILITIES_API_PATH}"
    try:
        # camply's paginator mutates params, so each call gets a fresh dict.
        raw = provider._ridb_get_paginate(path=path, params={"full": "true"})
        kept = RecreationDotGov._filter_facilities_responses(responses=raw)
    except Exception as e:
        raise UpstreamError(str(e)) from e

    covered, covered_ids = [], set()
    for facility in kept:
        _, campground = RecreationDotGov.process_facilities_responses(facility=facility)
        if campground is None:
            continue
        latitude, longitude = _coordinates(facility)
        covered.append({
            "id": int(campground.facility_id), "name": campground.facility_name,
            "latitude": latitude, "longitude": longitude,
        })
        covered_ids.add(str(facility["FacilityID"]))

    not_monitored = []
    for facility in raw:
        if facility.get("FacilityTypeDescription") != RecreationDotGov.facility_type:
            continue
        if str(facility.get("FacilityID")) in covered_ids or not _has_location(facility):
            continue
        if facility.get("Reservable") and facility.get("Enabled"):
            continue  # passed camply's filter but failed to parse; camply skips it too
        try:
            facility_id = int(facility["FacilityID"])
        except (KeyError, TypeError, ValueError):
            continue
        latitude, longitude = _coordinates(facility)
        not_monitored.append({
            "id": facility_id,
            "name": str(facility.get("FacilityName") or f"ID {facility_id}").title(),
            "reason": "not_reservable" if not facility.get("Reservable") else "disabled",
            "latitude": latitude,
            "longitude": longitude,
        })

    return {"rec_area_id": rec_area_id, "covered": _by_name(covered), "not_monitored": _by_name(not_monitored)}


def list_campsites(campground_ids: list) -> list:
    return _list_campsites_cached(tuple(sorted(campground_ids)))


@lru_cache(maxsize=128)
def _list_campsites_cached(campground_ids):
    provider = _get_provider()
    results = []
    try:
        for facility_id in campground_ids:
            for site in provider.paginate_recdotgov_campsites(facility_id=facility_id):
                results.append({
                    "id": site.campsite_id,
                    "name": site.name,
                    "loop": site.loop,
                    "campground_id": facility_id,
                })
    except Exception as e:
        raise UpstreamError(str(e)) from e
    return results


def resolve_campsites(ids: list) -> list:
    provider = _get_provider()
    results = []
    for campsite_id in ids:
        try:
            response = provider.get_campsite_by_id(campsite_id=campsite_id)
        except Exception:
            continue
        results.append({
            "id": response.CampsiteID,
            "name": response.CampsiteName,
            "loop": response.Loop,
            "campground_id": response.FacilityID,
        })
    return results
