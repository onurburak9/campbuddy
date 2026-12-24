from typing import Dict, Optional, List
from datetime import date, datetime
from pydantic import BaseModel, Field, validator
from db.models import ScanStatus, ScanOutcome
from core.availability import EQUIPMENT_TYPES
from core.site_fit import PREFERENCE_KEYS
import re


def _check_site_preferences(v):
    """{"shade": "must", "water": "nice"}: known keys only, strength must/nice."""
    if v is None:
        return v
    for key, strength in v.items():
        if key not in PREFERENCE_KEYS:
            raise ValueError(f"Unknown site preference: {key}. Must be one of: {sorted(PREFERENCE_KEYS)}")
        if strength not in ("must", "nice"):
            raise ValueError(f"site_preferences[{key}] must be 'must' or 'nice'")
    return v or None

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def normalize_email(v: str) -> str:
    """Emails are matched trimmed and lowercased: "Bob@Gmail.com " is bob@gmail.com (#155).

    Only spaces are trimmed; a newline still fails the format check.
    """
    return v.strip(" ").lower() if isinstance(v, str) else v


def _valid_email(v):
    v = normalize_email(v)
    if not isinstance(v, str) or not _EMAIL_RE.fullmatch(v):
        raise ValueError("Invalid email format")
    return v

VALID_PROVIDERS = {
    "RecreationDotGov",
    "Yellowstone",
    "GoingToCamp",
    "ReserveCalifornia",
    "AlabamaStateParks",
    "ArizonaStateParks",
    "FloridaStateParks",
    "MinnesotaStateParks",
    "MissouriStateParks",
    "OhioStateParks",
    "VirginiaStateParks",
    "NorthernTerritory",
    "FairfaxCountyParks",
    "MaricopaCountyParks",
    "OregonMetro",
    "RecreationDotGovTicket",
    "RecreationDotGovTimedEntry",
    "RecreationDotGovDailyTicket",
    "RecreationDotGovDailyTimedEntry",
}


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)

    _normalize = validator("email", allow_reuse=True)(normalize_email)


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=8)

    _email = validator("email", allow_reuse=True)(_valid_email)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=3)

    _email = validator("email", allow_reuse=True)(_valid_email)


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=1)
    password: str = Field(..., min_length=8)


class MeResponse(BaseModel):
    id: int
    email: str
    scan_limit: int
    scans_used: int
    has_telegram: bool
    is_admin: bool
    has_recgov_credentials: bool

    class Config:
        orm_mode = True


class SearchWindow(BaseModel):
    start_date: date
    end_date: date

    @validator("end_date")
    def end_after_start(cls, v, values):
        if "start_date" in values and v <= values["start_date"]:
            raise ValueError("end_date must be after start_date")
        return v


class ScanCreate(BaseModel):
    provider: str = "RecreationDotGov"
    name: Optional[str] = None
    polling_interval: int = Field(300, ge=60)
    rec_area_ids: Optional[List[int]] = None
    campground_ids: Optional[List[int]] = None
    campsite_ids: Optional[List[int]] = None
    search_windows: List[SearchWindow] = Field(..., min_items=1)
    nights: int = Field(1, ge=1)
    days_of_week: Optional[List[int]] = None
    weekends_only: bool = False
    equipment_types: Optional[List[str]] = None
    site_preferences: Optional[Dict[str, str]] = None
    notify_via_email: bool = True
    notify_via_telegram: bool = False
    notify_on_new_only: bool = True
    auto_book: bool = False

    @validator("provider")
    def valid_provider(cls, v):
        if v not in VALID_PROVIDERS:
            raise ValueError(f"Unknown provider: {v}. Must be one of: {sorted(VALID_PROVIDERS)}")
        return v

    @validator("days_of_week", each_item=True)
    def valid_day(cls, v):
        if v < 0 or v > 6:
            raise ValueError("days_of_week values must be 0-6 (Monday=0, Sunday=6)")
        return v

    @validator("equipment_types", each_item=True)
    def valid_equipment_type(cls, v):
        if v not in EQUIPMENT_TYPES:
            raise ValueError(f"Unknown equipment_type: {v}. Must be one of: {sorted(EQUIPMENT_TYPES)}")
        return v

    @validator("site_preferences")
    def valid_site_preferences(cls, v):
        return _check_site_preferences(v)


class ScanUpdate(BaseModel):
    name: Optional[str] = None
    polling_interval: Optional[int] = Field(None, ge=60)
    rec_area_ids: Optional[List[int]] = None
    campground_ids: Optional[List[int]] = None
    campsite_ids: Optional[List[int]] = None
    search_windows: Optional[List[SearchWindow]] = None
    nights: Optional[int] = Field(None, ge=1)
    days_of_week: Optional[List[int]] = None
    weekends_only: Optional[bool] = None
    equipment_types: Optional[List[str]] = None
    site_preferences: Optional[Dict[str, str]] = None
    notify_via_email: Optional[bool] = None
    notify_via_telegram: Optional[bool] = None
    notify_on_new_only: Optional[bool] = None
    auto_book: Optional[bool] = None

    @validator("search_windows")
    def at_least_one_window(cls, v):
        if v is not None and len(v) == 0:
            raise ValueError("search_windows must not be empty")
        return v

    @validator("days_of_week", each_item=True)
    def valid_day(cls, v):
        if v < 0 or v > 6:
            raise ValueError("days_of_week values must be 0-6 (Monday=0, Sunday=6)")
        return v

    @validator("equipment_types", each_item=True)
    def valid_equipment_type(cls, v):
        if v not in EQUIPMENT_TYPES:
            raise ValueError(f"Unknown equipment_type: {v}. Must be one of: {sorted(EQUIPMENT_TYPES)}")
        return v

    @validator("site_preferences")
    def valid_site_preferences(cls, v):
        return _check_site_preferences(v)


class ScanResponse(BaseModel):
    id: int
    user_id: int
    provider: str
    name: Optional[str]
    status: ScanStatus
    polling_interval: int
    rec_area_ids: Optional[List[int]]
    campground_ids: Optional[List[int]]
    campsite_ids: Optional[List[int]]
    search_windows: List[dict]
    nights: int
    days_of_week: Optional[List[int]]
    weekends_only: bool
    equipment_types: Optional[List[str]]
    site_preferences: Optional[Dict[str, str]] = None
    notify_via_email: bool
    notify_via_telegram: bool
    notify_on_new_only: bool
    auto_book: bool
    created_at: datetime
    last_run_at: Optional[datetime] = None

    class Config:
        orm_mode = True

    @validator("search_windows", each_item=True)
    def flag_expired_windows(cls, w):
        w = dict(w)
        w["expired"] = date.fromisoformat(str(w["end_date"])) < date.today()
        return w


class ScanRunResponse(BaseModel):
    id: int
    scan_id: int
    started_at: datetime
    finished_at: Optional[datetime]
    outcome: Optional[ScanOutcome]
    sites_found: int
    error_message: Optional[str]

    class Config:
        orm_mode = True


class ScanResultResponse(BaseModel):
    id: int
    scan_run_id: int
    scan_id: int
    campsite_id: str
    facility_id: Optional[str]
    facility_name: str
    recreation_area_id: Optional[str]
    recreation_area: Optional[str]
    site_name: str
    campsite_type: str
    booking_date: date
    booking_end_date: date
    booking_url: str
    first_seen_at: datetime
    last_seen_at: datetime
    is_available: bool
    cart_added: bool
    cart_added_at: Optional[datetime] = None
    cart_error: Optional[str] = None
    notified: bool
    notified_at: Optional[datetime] = None

    class Config:
        orm_mode = True


class DailyStatsBucket(BaseModel):
    date: date
    runs: int
    successes: int
    no_results: int
    errors: int
    new_sites: int


class ScanStatsResponse(BaseModel):
    sites_found: int
    in_cart: int
    total_runs: int
    success_rate: int
    hit_rate: int
    next_run_at: Optional[datetime]
    last_run_duration_seconds: Optional[float]

    class Config:
        orm_mode = True


class RunsCountResponse(BaseModel):
    total: int


class FeedbackCreate(BaseModel):
    page_path: str = Field(..., min_length=1, max_length=500)
    message: str = Field(..., min_length=1, max_length=2000)


class ProfileUpdate(BaseModel):
    email: Optional[str] = None
    telegram_chat_id: Optional[str] = None
    recreationgov_email: Optional[str] = None
    recreationgov_password: Optional[str] = None
    # Required when email changes (#155).
    current_password: Optional[str] = None

    # pre=True: pydantic v1 skips plain validators for an explicit null, and an
    # account with no email would get no alerts.
    _email = validator("email", pre=True, allow_reuse=True)(_valid_email)


class ProfileResponse(BaseModel):
    id: int
    email: str
    telegram_chat_id: Optional[str]
    recreationgov_email: Optional[str]
    scan_limit: int

    class Config:
        orm_mode = True


class RecreationAreaResult(BaseModel):
    id: int
    name: str
    state: Optional[str] = None
    type: Optional[str] = None


class CampgroundResult(BaseModel):
    id: int
    name: str
    recreation_area: str
    recreation_area_id: int
    # Null when Recreation.gov has no location for the campground.
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class CoverageCampground(BaseModel):
    id: int
    name: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class NotMonitoredCampground(CoverageCampground):
    reason: str  # "not_reservable" | "disabled"


class RecreationAreaCoverage(BaseModel):
    rec_area_id: int
    covered: List[CoverageCampground]
    not_monitored: List[NotMonitoredCampground]


class CampsiteResult(BaseModel):
    id: int
    name: str
    loop: str
    campground_id: int


class AdminUserResponse(BaseModel):
    id: int
    email: str
    is_admin: bool
    scan_limit: int
    scans_used: int
    has_telegram: bool
    created_at: datetime


class AdminScanResponse(BaseModel):
    id: int
    user_id: int
    user_email: str
    provider: str
    name: Optional[str]
    status: ScanStatus
    polling_interval: int
    auto_book: bool
    created_at: datetime
    last_run_at: Optional[datetime] = None
    next_run_at: Optional[datetime] = None
    # Percent of finished checks in the last 24h that went through; None without any.
    checks_ok_24h: Optional[int] = None
    failing: bool = False


class CartReasonCount(BaseModel):
    reason: str
    count: int


class AdminCartSummaryResponse(BaseModel):
    days: int
    added: int
    failed: int
    not_tried: int
    reasons: List[CartReasonCount]


class AdminConfigResponse(BaseModel):
    grafana_url: Optional[str] = None
    grafana_logs_datasource_uid: str
    grafana_logs_container: str


class AdminScanDetailResponse(ScanResponse):
    user_email: str
