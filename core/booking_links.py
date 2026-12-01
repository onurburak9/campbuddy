import re
from datetime import date
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

_CAMPSITE_PATH = re.compile(r"/camping/campsites/\d+/?")


def dated_booking_url(url: str, check_in: date, check_out: date) -> str:
    # Verified live 2026-11-30: the campsite page pre-selects startDate/endDate
    # given as MM/DD/YYYY (slashes may be %2F). ISO dates, arrival_dt and the
    # campground page are ignored, so anything else is passed through untouched.
    parts = urlsplit(url)
    if parts.netloc != "www.recreation.gov" or not _CAMPSITE_PATH.fullmatch(parts.path):
        return url
    query = [(k, v) for k, v in parse_qsl(parts.query) if k not in ("startDate", "endDate")]
    query += [
        ("startDate", check_in.strftime("%m/%d/%Y")),
        ("endDate", check_out.strftime("%m/%d/%Y")),
    ]
    return urlunsplit(parts._replace(query=urlencode(query)))
