from datetime import date

from core.booking_links import dated_booking_url


def test_campsite_url_gets_encoded_dates():
    assert dated_booking_url(
        "https://www.recreation.gov/camping/campsites/42035",
        date(2027, 1, 13), date(2027, 1, 16),
    ) == (
        "https://www.recreation.gov/camping/campsites/42035"
        "?startDate=01%2F13%2F2027&endDate=01%2F16%2F2027"
    )


def test_non_recgov_url_unchanged():
    url = "https://reservecalifornia.com/site/123"
    assert dated_booking_url(url, date(2027, 1, 13), date(2027, 1, 14)) == url


def test_campground_url_unchanged():
    # The campground page ignores startDate/endDate (verified live 2026-11-30).
    url = "https://www.recreation.gov/camping/campgrounds/233683"
    assert dated_booking_url(url, date(2027, 1, 13), date(2027, 1, 14)) == url


def test_existing_query_is_replaced_not_doubled():
    out = dated_booking_url(
        "https://www.recreation.gov/camping/campsites/42035?startDate=x&foo=1",
        date(2027, 1, 13), date(2027, 1, 14),
    )
    assert out.count("?") == 1
    assert "foo=1" in out
    assert "startDate=01%2F13%2F2027" in out
    assert "startDate=x" not in out


def test_never_adds_book_now():
    out = dated_booking_url(
        "https://www.recreation.gov/camping/campsites/1", date(2027, 1, 13), date(2027, 1, 14)
    )
    assert "book_now" not in out
