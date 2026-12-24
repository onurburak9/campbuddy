from datetime import date
from unittest.mock import MagicMock

from core.alerts import (
    AlertScan,
    NotificationPayload,
    availability_email,
    availability_telegram,
    digest_email,
    digest_telegram,
    format_stay,
    scan_stopped_email,
)

BASE = "https://cb.example.com"
SCAN = AlertScan(42, "Winter trip", [(date(2027, 1, 8), date(2027, 1, 31))], 3)

HOW_THIS_WORKS = [
    "Cancelled sites go fast. Open the link as soon as you can.",
    "On Recreation.gov, press Add to Cart and sign in if asked. Your dates are already filled in. "
    "The cart holds the site for 15 minutes while you check out.",
    "CampBuddy only spots openings. It never books, holds or charges anything; "
    "you finish the reservation on Recreation.gov.",
    "Site gone when you get there? Someone else got it first. "
    "CampBuddy keeps watching and will alert you if another opens.",
]


def _p(facility="Acorn Campground", site="088", start=date(2027, 1, 13), end=date(2027, 1, 16),
       area="New Hogan Lake", url_id=42035, campsite_type="STANDARD NONELECTRIC", cart_added=False):
    return NotificationPayload(
        facility_name=facility, site_name=site, campsite_type=campsite_type,
        booking_date=start, booking_end_date=end,
        booking_url=f"https://www.recreation.gov/camping/campsites/{url_id}",
        cart_added=cart_added, nights=(end - start).days, recreation_area=area,
    )


def _plain(html_or_text: str) -> str:
    # Copy assertions should not depend on where <b> tags fall.
    import re
    return re.sub(r"<[^>]+>", "", html_or_text)


def test_html_escapes_ridb_strings():
    name = "Acorn <script>alert(1)</script> & Co"
    parts = availability_email([_p(facility=name, site='7"<i>', area="Lake & <b>")], SCAN, BASE)
    assert "Acorn &lt;script&gt;alert(1)&lt;/script&gt; &amp; Co" in parts.html
    assert "<script>alert" not in parts.html
    assert "Site 7&quot;&lt;i&gt;" in parts.html
    assert "<i>" not in parts.html
    assert "Lake &amp; &lt;b&gt;" in parts.html
    assert name in parts.text


def test_groups_sites_by_campground():
    payloads = [
        _p(site="088", url_id=1),
        _p(facility="Oak Knoll Campground", site="A12", url_id=2),
        _p(site="104", url_id=3),
    ]
    h = availability_email(payloads, SCAN, BASE).html
    assert h.index("Site 088") < h.index("Site 104") < h.index("Oak Knoll Campground")
    assert h.count(">Acorn Campground<") == 1


def test_multi_site_heading_and_subject():
    payloads = [_p(url_id=1), _p(site="104", url_id=2), _p(facility="Oak Knoll Campground", url_id=3)]
    parts = availability_email(payloads, SCAN, BASE)
    assert "3 sites just opened at 2 campgrounds" in parts.html
    assert "3 sites just opened at 2 campgrounds" in parts.text
    assert parts.subject.startswith("3 sites just opened — 2 campgrounds")


def test_single_site_heading_names_campground():
    parts = availability_email([_p()], SCAN, BASE)
    assert "1 site just opened at Acorn Campground" in parts.html
    assert parts.subject == "1 site just opened — Acorn Campground, New Hogan Lake [Jan 13-16]"


def test_multi_night_dates_shown():
    parts = availability_email([_p()], SCAN, BASE)
    for body in (parts.html, parts.text):
        assert "Wed, Jan 13 → Sat, Jan 16, 2027" in body
        assert "3 nights" in body
        assert "01/13/2027 – 01/16/2027" in _plain(body)


def test_one_night_is_singular():
    parts = availability_email([_p(end=date(2027, 1, 14))], SCAN, BASE)
    assert "1 night" in parts.text and "1 nights" not in parts.text


def test_every_site_has_dated_button():
    payloads = [_p(url_id=1), _p(site="104", url_id=2)]
    parts = availability_email(payloads, SCAN, BASE)
    for i in (1, 2):
        url = f"https://www.recreation.gov/camping/campsites/{i}?startDate=01%2F13%2F2027&endDate=01%2F16%2F2027"
        assert f'href="{url.replace("&", "&amp;")}"' in parts.html
        assert url in parts.text.splitlines()
    assert parts.html.count("Book this site now →") == 2


def test_plain_text_links_on_own_lines():
    text = availability_email([_p(url_id=1), _p(site="104", url_id=2)], SCAN, BASE).text
    for line in text.splitlines():
        if "https://" in line:
            assert line.startswith("https://"), line


def test_scan_links_from_base_url():
    parts = availability_email([_p()], SCAN, "https://cb.example.com/")
    for body in (parts.html, parts.text):
        assert "https://cb.example.com/scans/42" in body
        assert "https://cb.example.com/scans/42/settings" in body
        assert "//scans" not in body


def test_how_this_works_copy_and_no_autobook_wording():
    parts = availability_email([_p()], SCAN, BASE)
    for body in (_plain(parts.html), parts.text):
        assert "How this works" in body
        for sentence in HOW_THIS_WORKS:
            assert sentence in body, sentence
        assert "uto-book" not in body
        assert "automatically" not in body


def test_unnamed_scan_never_prints_none():
    scan = AlertScan(42, None, [(date(2027, 1, 8), date(2027, 1, 31))], 3)
    parts = availability_email([_p()], scan, BASE)
    for body in (parts.html, parts.text, parts.subject, parts.preheader):
        assert "None" not in body
    assert "Found by your CampBuddy scan" in _plain(parts.html)
    assert "Found by your CampBuddy scan" in parts.text


def test_area_omitted_when_missing_or_same():
    for area in (None, "Acorn Campground"):
        parts = availability_email([_p(area=area)], SCAN, BASE)
        assert "None" not in parts.html and "None" not in parts.text
        assert "Acorn Campground, Acorn Campground" not in parts.text
        assert ">Acorn Campground<" in parts.html


def test_format_stay_same_year():
    assert format_stay(date(2027, 1, 13), date(2027, 1, 16)) == "Wed, Jan 13 → Sat, Jan 16, 2027"


def test_format_stay_cross_year():
    assert format_stay(date(2026, 12, 31), date(2027, 1, 2)) == "Thu, Dec 31, 2026 → Sat, Jan 2, 2027"


def test_footer_explains_why():
    parts = availability_email([_p()], SCAN, BASE)
    for body in (_plain(parts.html), parts.text):
        assert "Winter trip" in body
        assert "Jan 8 – Jan 31, 2027" in body
        assert "3 nights" in body
        assert "Pause or edit this scan" in body
        assert "CampBuddy is not affiliated with Recreation.gov." in body


def test_preheader_names_site_dates_and_action():
    parts = availability_email([_p()], SCAN, BASE)
    assert parts.preheader == "Site 088 · Jan 13-16. Open the link and press Add to Cart. Cancelled sites go fast."
    assert parts.preheader in parts.html


def test_non_recgov_booking_url_left_alone():
    p = _p()
    p.booking_url = "https://reservecalifornia.com/site/9"
    parts = availability_email([p], SCAN, BASE)
    assert "https://reservecalifornia.com/site/9" in parts.text.splitlines()


def test_alert_scan_from_scan_parses_iso_windows():
    scan = MagicMock()
    scan.id = 42
    scan.name = "Winter trip"
    scan.nights = 3
    scan.search_windows = [{"start_date": "2027-01-08", "end_date": "2027-01-31"}]
    a = AlertScan.from_scan(scan)
    assert a == AlertScan(42, "Winter trip", [(date(2027, 1, 8), date(2027, 1, 31))], 3)


# ---------------------------------------------------------------------------
# Telegram
# ---------------------------------------------------------------------------

TG_CLOSING = "👉 Open the link and press Add to Cart now. Cancelled sites go fast."
DATED_42035 = "https://www.recreation.gov/camping/campsites/42035?startDate=01%2F13%2F2027&endDate=01%2F16%2F2027"


def test_telegram_order_site_dates_then_link():
    assert availability_telegram([_p()], SCAN, BASE).splitlines() == [
        "🏕 1 site just opened at Acorn Campground",
        "",
        "Site 088 · Wed, Jan 13 – Sat, Jan 16 (3 nights)",
        DATED_42035,
        "",
        TG_CLOSING,
    ]


def test_telegram_groups_with_pin_when_multiple_campgrounds():
    text = availability_telegram([_p(url_id=1), _p(facility="Oak Knoll Campground", site="A12", url_id=2)], SCAN, BASE)
    lines = text.splitlines()
    assert lines[0] == "🏕 2 sites just opened at 2 campgrounds"
    acorn = lines.index("📍 Acorn Campground, New Hogan Lake")
    oak = lines.index("📍 Oak Knoll Campground, New Hogan Lake")
    assert acorn < lines.index("Site 088 · Wed, Jan 13 – Sat, Jan 16 (3 nights)") < oak
    assert "📍" not in availability_telegram([_p()], SCAN, BASE)


def test_telegram_no_autobook_wording():
    text = availability_telegram([_p()], SCAN, BASE)
    assert "uto-book" not in text
    assert "⏳" not in text


def test_telegram_truncates_many_sites():
    text = availability_telegram([_p(site=str(i), url_id=i) for i in range(60)], SCAN, BASE)
    assert len(text) <= 4000
    assert text.endswith("more — see all: https://cb.example.com/scans/42/results")


def test_telegram_unnamed_or_odd_names_are_plain_text():
    text = availability_telegram([_p(facility="Acorn <b> & Co")], SCAN, BASE)
    assert "Acorn <b> & Co" in text


def test_digest_telegram_marks_carted():
    text = digest_telegram([_p(site="088", url_id=1, cart_added=True), _p(site="104", url_id=2)], SCAN, BASE)
    lines = text.splitlines()
    assert lines[0] == "🏕 1 of 2 sites is in your Recreation.gov cart"
    assert "✅ Site 088 · Wed, Jan 13 – Sat, Jan 16 (3 nights)" in lines
    assert "Site 104 · Wed, Jan 13 – Sat, Jan 16 (3 nights)" in lines
    assert lines[-1] == "✅ In your Recreation.gov cart — check out within ~15 min"


def test_digest_telegram_footer_when_nothing_carted():
    text = digest_telegram([_p()], SCAN, BASE)
    assert text.splitlines()[-1] == "👉 Open the links and press Add to Cart."


# ---------------------------------------------------------------------------
# Cart-results digest (admin-only auto-book)
# ---------------------------------------------------------------------------


def test_digest_email_badges():
    parts = digest_email([_p(site="088", url_id=1, cart_added=True), _p(site="104", url_id=2)], SCAN, BASE)
    h = parts.html
    carted, uncarted = h.index("Site 088"), h.index("Site 104")
    assert h.index("In your cart — check out within ~15 min") < carted
    assert carted < h.index("Open on Recreation.gov →") < uncarted
    assert carted < h.index("Not carted — book it yourself") < uncarted
    assert h.index("Book this site now →") > uncarted
    assert "In your cart — check out within ~15 min" in parts.text
    assert "Not carted — book it yourself" in parts.text


def test_digest_email_heading_counts():
    payloads = [_p(url_id=1, cart_added=True), _p(site="104", url_id=2, cart_added=True), _p(site="7", url_id=3)]
    parts = digest_email(payloads, SCAN, BASE)
    assert "2 of 3 sites are in your Recreation.gov cart" in parts.html
    assert "2 of 3 sites are in your Recreation.gov cart" in parts.text


def test_digest_email_note():
    note = ("Sign in on Recreation.gov and open your cart to check out. "
            "Holds last 15 minutes from when the site was added.")
    parts = digest_email([_p(cart_added=True)], SCAN, BASE)
    assert note in _plain(parts.html)
    assert note in parts.text


def test_digest_email_escapes_ridb_strings():
    parts = digest_email([_p(facility="Acorn <script>x</script>")], SCAN, BASE)
    assert "Acorn &lt;script&gt;x&lt;/script&gt;" in parts.html
    assert "<script>x" not in parts.html


def test_digest_email_no_old_wording():
    parts = digest_email([_p(), _p(site="2", url_id=2, cart_added=True)], SCAN, BASE)
    for body in (parts.html, parts.text):
        assert "Auto-cart was not attempted" not in body
        assert "[IN CART" not in body
        assert "book manually" not in body


def test_digest_email_subject_keeps_current_format():
    parts = digest_email([_p()], SCAN, BASE)
    assert parts.subject == "1 site available — Acorn Campground, New Hogan Lake [Jan 13-16]"


# ---------------------------------------------------------------------------
# Scan stopped
# ---------------------------------------------------------------------------


def test_scan_stopped_email_copy():
    parts = scan_stopped_email(SCAN, BASE)
    assert parts.subject == "Winter trip: no upcoming dates left"
    for body in (_plain(parts.html), parts.text):
        assert "Winter trip has been stopped because all of its search dates are now in the past." in body
        assert "CampBuddy is not affiliated with Recreation.gov." in body
    assert "Edit scan →" in parts.html
    assert 'href="https://cb.example.com/scans/42/settings"' in parts.html
    assert "https://cb.example.com/scans/42/settings" in parts.text.splitlines()


def test_scan_stopped_email_unnamed_scan():
    parts = scan_stopped_email(AlertScan(42, None, [], 1), BASE)
    assert parts.subject == "Your scan: no upcoming dates left"
    assert "None" not in parts.html and "None" not in parts.text


def test_scan_stopped_email_escapes_scan_name():
    parts = scan_stopped_email(AlertScan(42, "<b>me</b>", [], 1), BASE)
    assert "&lt;b&gt;me&lt;/b&gt;" in parts.html
    assert "<b>me</b>" not in parts.html


# ---------------------------------------------------------------------------
# Final-review fixes
# ---------------------------------------------------------------------------


def test_large_alert_stays_under_gmail_clip_limit():
    payloads = [_p(site=str(i), url_id=i) for i in range(60)]
    parts = availability_email(payloads, SCAN, BASE)
    assert len(parts.html.encode("utf-8")) < 100_000
    assert parts.html.count("Book this site now →") == 25
    assert "…and 35 more sites" in parts.html
    assert 'href="https://cb.example.com/scans/42/results"' in parts.html
    assert "Pause or edit this scan" in parts.html
    assert sum(1 for line in parts.text.splitlines() if line.startswith("Site ")) == 60


def test_large_digest_is_capped_too():
    parts = digest_email([_p(site=str(i), url_id=i) for i in range(60)], SCAN, BASE)
    assert len(parts.html.encode("utf-8")) < 100_000
    assert "…and 35 more sites" in parts.html


def test_telegram_truncation_points_to_scan_results_not_email():
    text = availability_telegram([_p(site=str(i), url_id=i) for i in range(60)], SCAN, BASE)
    assert len(text) <= 4000
    assert text.endswith("more — see all: https://cb.example.com/scans/42/results")
    assert "see email" not in text


def test_rv_acronym_kept_in_site_type():
    parts = availability_email([_p(campsite_type="RV ELECTRIC")], SCAN, BASE)
    assert "RV electric" in parts.text
    assert "Rv electric" not in parts.html
    assert "Standard nonelectric" in availability_email([_p()], SCAN, BASE).text


# --- site-fit reasons -----------------------------------------------------------

FIT = ["Has: full shade, lakefront", "No: drive-in parking (walk-in site)"]


def test_fit_reasons_show_in_email_and_telegram():
    p = _p()
    p.fit_reasons = FIT
    email = availability_email([p], SCAN, BASE)
    for body in (email.html, email.text):
        assert all(line in body for line in FIT)
    assert "\n".join(FIT) in availability_telegram([p], SCAN, BASE)


def test_no_fit_reasons_add_nothing():
    email = availability_email([_p()], SCAN, BASE)
    for body in (email.html, email.text, availability_telegram([_p()], SCAN, BASE)):
        assert "Has: " not in body and "No: " not in body


def test_scan_paused_email_says_why_and_how_to_fix_it():
    from core.alerts import scan_paused_email
    parts = scan_paused_email(SCAN, "None of these campgrounds can be booked.", BASE)
    assert parts.subject.endswith("paused: it needs a change")
    assert "None of these campgrounds can be booked." in parts.text
    assert "Resume" in parts.text
    assert f"/scans/{SCAN.id}/settings" in parts.text


def test_setup_problems_are_explained_and_outages_are_not():
    from core.alerts import setup_problem
    assert "can be booked" in setup_problem("No campgrounds found to search")
    assert "days of the week" in setup_problem("No search days configured. Exiting")
    assert "booking site" in setup_problem("Unsupported provider: ReserveCalifornia")
    assert "no area" in setup_problem("Scan 3 has no targeting: at least one of rec_area_ids ...")
    assert setup_problem("RetryError[<Future raised ReadTimeout>]") is None
    assert setup_problem("Something went wrong in fetching data from the RecreationDotGov API.") is None
    assert setup_problem(None) is None
