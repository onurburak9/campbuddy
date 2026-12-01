# Rich HTML Availability Alerts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Availability alerts become a `multipart/alternative` email with one card and one dated **Book this site now →** button per site. A matching Telegram message goes out alongside it, and the digest and scan-stopped emails use the same layout.

**Architecture:** The content and its transport are kept apart:
- `core/booking_links.py` builds the dated Recreation.gov link.
- `core/email_layout.py` holds the email-safe HTML shell and the multipart builder.
- `core/alerts.py` turns payloads plus scan context into email parts and Telegram text.
- `core/notifier.py` keeps only sending (SMTP/Telegram) and the `notify_*` orchestration.

**Tech Stack:** Python 3 stdlib (`email.mime`, `html`, `urllib.parse`), `requests` for Telegram, pytest + pytest-mock. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-30-rich-html-alerts-design.md`

## Global Constraints

- Dated link format: `https://www.recreation.gov/camping/campsites/{id}?startDate=MM%2FDD%2FYYYY&endDate=MM%2FDD%2FYYYY`. Build it with `urlencode`. Only rewrite URLs whose host is `www.recreation.gov` and whose path matches `/camping/campsites/<digits>`. All other URLs pass through unchanged. Never add `book_now`.
- `ScanResult.booking_url` stays undated. The dated URL is built when the alert is composed.
- Every RIDB string (facility name, recreation area, site name, campsite type), plus the scan name, goes through `html.escape(s, quote=True)` in HTML, including `href` values.
- HTML rules:
  - table layout with inline CSS
  - no `<img>`, `<script>` or external URLs other than the links themselves
  - a hidden preheader span
  - buttons as `<td bgcolor=…>` wrapping an `<a style="display:block">`
  - one `<style>` block with `@media (prefers-color-scheme: dark)`
- Telegram: plain text, no `parse_mode`. Keep the 4000-char limit with the `"... and N more — see email."` suffix.
- Scan links: `{app_base_url.rstrip('/')}/scans/{id}` ("View scan") and `{…}/scans/{id}/settings` ("Pause or edit this scan").
- Colours come from the frontend `forest` palette, with light/dark values as in the mockup:
  - **light:** page `#f4f2ee`, card `#ffffff`, text `#1b2a20`, muted `#5d6b62`, button `#235732`
  - **dark:** page `#0f1712`, card `#18231c`, text `#e8efe9`, button `#3f9a5e`
- Masked recipient logging (`mask_email`) stays on every send.
- Exact copy (customer-facing; don't reword):
  - Button: `Book this site now →`
  - Under the button: `Dates are filled in for you: {MM/DD/YYYY} – {MM/DD/YYYY}`
  - Heading: `{n} site(s) just opened at {facility_name | "K campgrounds"}`
  - Found-by line: `Found by your scan {name}` (if the scan has no name: `Found by your CampBuddy scan`)
  - How this works (title `How this works`):
    1. `Cancelled sites go fast. Open the link as soon as you can.`
    2. `On Recreation.gov, press Add to Cart and sign in if asked. Your dates are already filled in. The cart holds the site for 15 minutes while you check out.`
    3. `CampBuddy only spots openings. It never books, holds or charges anything; you finish the reservation on Recreation.gov.`
    4. `Site gone when you get there? Someone else got it first. CampBuddy keeps watching and will alert you if another opens.`
  - Footer: `You're getting this because your scan {name} ({windows}) is watching these campgrounds.` · `Pause or edit this scan` · `CampBuddy is not affiliated with Recreation.gov.`
  - Telegram closing line: `👉 Open the link and press Add to Cart now. Cancelled sites go fast.`
- Remove from all customer copy: "Auto-booking is in progress", "Could not add to cart automatically", "Auto-cart was not attempted".

## Review Focus

1. **Many sites in one run (e.g. 60):** the Telegram availability message must truncate under 4000 chars with the "see email" suffix rather than make Telegram reject it. Today only the digest truncates. → test in Task 4.
2. **Non-campsite or already-parameterised `booking_url`** (another provider, or a URL with `?foo=1`): it is returned unchanged and never gets a doubled `?`. → test in Task 1.
3. **Scan with `name=None`:** the heading, footer and Telegram must never print "None". → test in Task 3.
4. **`recreation_area` None or equal to the facility name:** no empty eyebrow line and no "Acorn, Acorn". → test in Task 3.
5. **`APP_BASE_URL` with a trailing slash, and stays that cross a year boundary** (Dec 31 → Jan 2): no `//scans`, and both years shown. → tests in Task 3.

---

### Task 1: Dated booking links + doc correction

**Files:**
- Create: `core/booking_links.py`
- Test: `tests/test_booking_links.py`
- Modify: `docs/superpowers/recreation-gov-checkout-flow.md` (the "Why not URL parameters?" section, ~line 52)
- Modify: `ARCHITECTURE.md:118`

**Interfaces:**
- Produces: `dated_booking_url(url: str, check_in: date, check_out: date) -> str`

- [ ] **Step 1: Write failing tests**

```python
def test_campsite_url_gets_encoded_dates():
    assert dated_booking_url("https://www.recreation.gov/camping/campsites/42035",
                             date(2027, 1, 13), date(2027, 1, 16)) == (
        "https://www.recreation.gov/camping/campsites/42035"
        "?startDate=01%2F13%2F2027&endDate=01%2F16%2F2027")

def test_non_recgov_url_unchanged():
    u = "https://reservecalifornia.com/site/123"
    assert dated_booking_url(u, date(2027, 1, 13), date(2027, 1, 14)) == u

def test_campground_url_unchanged():  # campground page ignores the dates (verified live)
    u = "https://www.recreation.gov/camping/campgrounds/233683"
    assert dated_booking_url(u, date(2027, 1, 13), date(2027, 1, 14)) == u

def test_existing_query_is_replaced_not_doubled():
    out = dated_booking_url("https://www.recreation.gov/camping/campsites/42035?startDate=x&foo=1",
                            date(2027, 1, 13), date(2027, 1, 14))
    assert out.count("?") == 1 and "foo=1" in out and "startDate=01%2F13%2F2027" in out and "startDate=x" not in out

def test_never_adds_book_now():
    assert "book_now" not in dated_booking_url(
        "https://www.recreation.gov/camping/campsites/1", date(2027, 1, 13), date(2027, 1, 14))
```

- [ ] **Step 2:** Run `.venv/bin/pytest tests/test_booking_links.py -v`. Expected: FAIL (`ModuleNotFoundError`).
- [ ] **Step 3: Implement `dated_booking_url`.** Use `urllib.parse.urlsplit`/`parse_qsl`/`urlencode`/`urlunsplit`. Match the path with `re.fullmatch(r"/camping/campsites/\d+/?", path)`. Format dates with `strftime("%m/%d/%Y")`. Add a one-line comment saying the format was verified live on 2026-11-30, and that the campground pages and ISO dates are ignored.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Docs.** In the checkout-flow doc, replace "Do not rely on URL parameters" with what was verified:
  - `startDate`/`endDate` in `MM/DD/YYYY` (slashes may be `%2F`) pre-select the dates on `/camping/campsites/{id}` in a fresh session.
  - `arrival_dt`, ISO dates and campground pages don't.
  - `book_now=true` exists and carts the site automatically, so CampBuddy doesn't use it.
  - The sidecar keeps the localStorage method.

  In `ARCHITECTURE.md:118`, add that alert links carry `startDate`/`endDate`.
- [ ] **Step 6: Commit.** Run `git add core/booking_links.py tests/test_booking_links.py docs/superpowers/recreation-gov-checkout-flow.md ARCHITECTURE.md && git commit -m "Build Recreation.gov links that open with the stay dates selected"`

---

### Task 2: Email layout shell

**Files:**
- Create: `core/email_layout.py`
- Test: `tests/test_email_layout.py`

**Interfaces:**
- Produces:
  - `@dataclass EmailParts: subject: str; preheader: str; text: str; html: str`
  - `esc(s: object) -> str`: `html.escape(str(s), quote=True)`
  - `button(href: str, label: str) -> str`: the full-width bulletproof button
  - `page(preheader: str, content_html: str, footer_html: str) -> str`: the full `<!doctype html>` document. It contains the brand row `⛺ CampBuddy`, a 600px max-width centred table, the dark-mode `<style>` (CSS classes `cb-page`, `cb-card`, `cb-text`, `cb-muted`, `cb-btn` that the media query overrides) and the hidden preheader.
  - `card(inner_html: str) -> str`, `section_title(eyebrow: str | None, title: str) -> str`, `bullets(items_html: list[str]) -> str`: small table helpers used by Task 3/5/6. Callers pass already-escaped HTML.
  - `build_message(parts: EmailParts, sender: str, to: str) -> MIMEMultipart`: `multipart/alternative` with the `text/plain` part first, then `text/html`, both utf-8.

- [ ] **Step 1: Write failing tests**

```python
def test_build_message_is_multipart_alternative_text_first():
    msg = build_message(EmailParts("S", "pre", "plain body", "<p>html</p>"), "a@x", "b@x")
    assert msg.get_content_type() == "multipart/alternative"
    assert [p.get_content_type() for p in msg.get_payload()] == ["text/plain", "text/html"]

def test_page_has_hidden_preheader_and_dark_mode_block():
    h = page("Site 088 · Jan 13-16", "<p>x</p>", "<p>f</p>")
    assert "Site 088 · Jan 13-16" in h and "display:none" in h
    assert "prefers-color-scheme: dark" in h

def test_page_has_no_images_or_scripts():
    h = page("p", "<p>x</p>", "<p>f</p>")
    assert "<img" not in h and "<script" not in h

def test_button_is_table_cell_with_escaped_href():
    b = button('https://x/?a=1&b="2"', "Go")
    assert "<td" in b and "bgcolor=" in b and 'href="https://x/?a=1&amp;b=&quot;2&quot;"' in b

def test_esc_escapes_quotes():
    assert esc('<a "b">&') == "&lt;a &quot;b&quot;&gt;&amp;"
```

- [ ] **Step 2:** Run `.venv/bin/pytest tests/test_email_layout.py -v`. Expected: FAIL.
- [ ] **Step 3: Implement.** Use the palette values from Global Constraints. Inline styles carry the light values, and the `<style>` media query swaps them to dark through the `cb-*` classes with `!important`. Font stack: `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Commit.** Run `git add core/email_layout.py tests/test_email_layout.py && git commit -m "Add an email-safe HTML layout for CampBuddy emails"`

---

### Task 3: Availability email content + sending

**Files:**
- Create: `core/alerts.py`
- Test: `tests/test_alerts.py`
- Modify: `core/notifier.py`:
  - delete `send_email`, `send_telegram`, `_available_body`
  - change `send_email_available`, `notify_available`
  - add an `_smtp_send` helper
- Modify: `tests/test_notifier.py`: delete the tests of the removed functions (`test_email_*` at lines 61–126, `test_telegram_*` at lines 148–178, `test_available_body_*`) and update the `notify_available` tests to the new signatures
- Modify: `cli.py:202-226` (`test-notify`)

**Interfaces:**
- Consumes: `dated_booking_url` (Task 1); `EmailParts`, `esc`, `button`, `page`, `card`, `section_title`, `bullets` (Task 2)
- Produces:
  - `@dataclass AlertScan: id: int; name: Optional[str]; windows: list[tuple[date, date]]; nights: int`
  - `AlertScan.from_scan(scan) -> AlertScan`: parses the ISO strings in `scan.search_windows`
  - `format_stay(start: date, end: date) -> str`: `"Wed, Jan 13 → Sat, Jan 16, 2027"`; across years: `"Thu, Dec 31, 2026 → Sat, Jan 2, 2027"`
  - `group_by_facility(payloads) -> list[tuple[str, list[NotificationPayload]]]`: keeps first-seen order
  - `availability_email(payloads: list[NotificationPayload], scan: AlertScan, base_url: str) -> EmailParts`
  - `notifier._smtp_send(msg, to: str, settings) -> None`: the starttls/login/sendmail block, shared by the sends this plan touches
  - `send_email_available(to: str, payloads, settings, scan: AlertScan) -> None`
  - `notify_available(scan, payloads, settings) -> None`: same signature as today; it builds `AlertScan.from_scan(scan)` once

- [ ] **Step 1: Write failing tests in `tests/test_alerts.py`.**

  Use a `_p(facility, site, start, end, area="New Hogan Lake", url_id=42035)` payload factory and `SCAN = AlertScan(42, "Winter trip", [(date(2027,1,8), date(2027,1,31))], 3)`. Tests:
  - `test_html_escapes_ridb_strings`: facility `Acorn <script>alert(1)</script> & Co`. The HTML contains `Acorn &lt;script&gt;alert(1)&lt;/script&gt; &amp; Co` and no `<script>alert`. The plain text contains the raw name.
  - `test_groups_sites_by_campground`: 2 sites at Acorn and 1 at Oak Knoll, given in the order Acorn, Oak Knoll, Acorn. In the HTML, Acorn appears before Oak Knoll, both Acorn sites appear before Oak Knoll, and Acorn appears as a campground title only once.
  - `test_multi_site_heading_and_subject`: 3 sites at 2 campgrounds → the heading is `3 sites just opened at 2 campgrounds` and the subject starts with `3 sites just opened — 2 campgrounds`.
  - `test_single_site_heading_names_campground`: `1 site just opened at Acorn Campground`.
  - `test_multi_night_dates_shown`: Jan 13 → Jan 16 shows `Wed, Jan 13 → Sat, Jan 16, 2027`, `3 nights` and `01/13/2027 – 01/16/2027` in both parts.
  - `test_every_site_has_dated_button`: each site's `startDate=01%2F13%2F2027&amp;endDate=01%2F16%2F2027` link appears inside an `href` (HTML) and, unescaped, on its own line (text). There is one `Book this site now →` per site.
  - `test_plain_text_links_on_own_lines`: every line that contains `https://` starts with `https://`.
  - `test_scan_links_from_base_url`: `base_url="https://cb.example.com/"` gives `https://cb.example.com/scans/42` and `https://cb.example.com/scans/42/settings`, with no `//scans`.
  - `test_how_this_works_copy_and_no_autobook_wording`: all four How-this-works sentences are present in both parts, and neither part mentions `Auto-book`, `auto-book` or `automatically`.
  - `test_unnamed_scan_never_prints_none`: `AlertScan(42, None, …)` → `None` does not appear in either part, and `Found by your CampBuddy scan` does.
  - `test_area_omitted_when_missing_or_same`: with `area=None` and `area="Acorn Campground"`, the eyebrow shows no `None` and the text shows no `Acorn Campground, Acorn Campground`.
  - `test_format_stay_cross_year`: `format_stay(date(2026,12,31), date(2027,1,2)) == "Thu, Dec 31, 2026 → Sat, Jan 2, 2027"`.
  - `test_footer_explains_why`: contains `Winter trip`, `Jan 8 – Jan 31, 2027`, `3 nights` and `CampBuddy is not affiliated with Recreation.gov.`
  - `test_alert_scan_from_scan_parses_iso_windows`: a MagicMock scan with `search_windows=[{"start_date": "2027-01-08", "end_date": "2027-01-31"}]` gives `windows == [(date(2027,1,8), date(2027,1,31))]`.

  In `tests/test_notifier.py`, add `test_available_email_is_multipart_with_html` (it patches `smtplib.SMTP` and sends through `notify_available` with a `_scan()` that has `id=7`, `name="X"` and `search_windows=[…]`, and `settings.app_base_url="https://cb.example.com"`). It asserts that the parsed message `is_multipart()` with a `text/html` part, and that `mask_email` is still used (the recipient does not appear in caplog).
- [ ] **Step 2:** Run `.venv/bin/pytest tests/test_alerts.py tests/test_notifier.py -v`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement `core/alerts.py`.** Lay it out as in the mockup:
  - header (heading, found-by line, "View scan" link)
  - per-group `section_title(area_or_None, facility)`, then one `card` per site: site name, type, a date chip from `format_stay`, `N nights`, `button(dated_url, "Book this site now →")` and the "Dates are filled in…" line
  - the How-this-works box
  - footer

  Subject: `f"{n} {noun} just opened — {header}{date_suffix}"`. `header` is `_location_label(first)` for a single facility, otherwise `"K campgrounds"`. `date_suffix` is the existing `[Jan 13-16]` rule; move `_location_label`, `_date_suffix` and the date-range helper from notifier into alerts and import them back.

  Preheader: `f"{'Site ' + name if n == 1 else f'{n} sites'}{' · ' + short_range if one range else ''}. Open the link and press Add to Cart. Cancelled sites go fast."`

  The plain text mirrors the HTML, with each URL on its own line.
- [ ] **Step 4: Rewire `core/notifier.py`.**
  - `send_email_available` builds the message with `build_message(availability_email(payloads, scan, settings.app_base_url), settings.smtp_from, to)` and sends it with `_smtp_send`.
  - `notify_available` drops the `auto_book` argument to `send_email_available`. Keep calling `send_telegram_available(..., scan.auto_book)` as is, because Task 4 changes that signature.
  - Delete `send_email`, `send_telegram` and `_available_body`.
  - Remove their tests and update the imports.
- [ ] **Step 5: Fix `cli.py test-notify`.** Use `booking_date = date.today() + timedelta(days=30)`, end = `+33`. The fixed 2026-07-04 date is now in the past and would make a dead dated link. Keep the "TEST —" prefixes.
- [ ] **Step 6:** Run `.venv/bin/pytest tests/ -q`. Expected: all PASS.
- [ ] **Step 7: Commit.** Run `git add -A core tests cli.py && git commit -m "Send availability alerts as an HTML email with a dated button per site"`

---

### Task 4: Telegram availability + digest wording

**Files:**
- Modify: `core/alerts.py`: add `availability_telegram`, `digest_telegram`, and a private `_telegram_truncate`
- Modify: `core/notifier.py`:
  - `send_telegram_available(chat_id, payloads, settings)` drops `auto_book`
  - `send_telegram_digest` uses `digest_telegram`
  - delete `_telegram_digest_body`
- Test: `tests/test_alerts.py`, `tests/test_notifier.py` (update the `test_digest_telegram_*` tests to the new line shapes)

**Interfaces:**
- Produces:
  - `availability_telegram(payloads) -> str`
  - `digest_telegram(payloads) -> str`
  - Both return text of at most 4000 chars.

- [ ] **Step 1: Write failing tests**
  - `test_telegram_order_site_dates_then_link`: for one site, the lines are, in order:
    - `🏕 1 site just opened at Acorn Campground`
    - (blank)
    - `Site 088 · Wed, Jan 13 – Sat, Jan 16 (3 nights)`
    - the dated URL
    - (blank)
    - the closing line from Global Constraints
  - `test_telegram_groups_with_pin_when_multiple_campgrounds`: `📍 Acorn Campground` appears before its sites, and the `📍` line only appears when there are ≥ 2 facilities.
  - `test_telegram_no_autobook_wording`: neither `Auto-book` nor `⏳` appears.
  - `test_telegram_truncates_many_sites`: 60 sites → `len(text) <= 4000` and the text ends with `more — see email.`
  - `test_digest_telegram_marks_carted`: a carted site line starts with `✅ `, and the footer is `✅ In your Recreation.gov cart — check out within ~15 min` when any site is carted, otherwise `👉 Open the links and press Add to Cart.`
- [ ] **Step 2:** Run `.venv/bin/pytest tests/test_alerts.py -k telegram -v`. Expected: FAIL.
- [ ] **Step 3: Implement.** Share one `_telegram_truncate(header: str, blocks: list[str], footer: str, limit=4000) -> str`. It counts *site blocks* (site line + URL) instead of matching line prefixes, adds whole blocks while there is room for the 80-char suffix reserve, then appends `f"\n... and {remaining} more — see email."`. The availability and digest messages both use it.
- [ ] **Step 4:** Run `.venv/bin/pytest tests/ -q`. Expected: all PASS.
- [ ] **Step 5: Commit.** Run `git add -A core tests && git commit -m "Match Telegram alerts to the email: site, dates, link, then Add to Cart"`

---

### Task 5: Cart-results digest email (admin-only) + duplicate-send fix

**Files:**
- Modify: `core/alerts.py`: add `digest_email`
- Modify: `core/notifier.py`:
  - `send_email_digest(to, payloads, settings, scan: AlertScan)`
  - `notify_cart_results`
  - delete `_digest_body`
- Test: `tests/test_alerts.py`, `tests/test_notifier.py`:
  - replace `test_notify_cart_results_unavailable_sends_email` and `..._sends_telegram` with the new no-send test
  - update the `test_digest_email_*` assertions

**Interfaces:**
- Consumes: `AlertScan`, layout helpers, `group_by_facility`, `format_stay`
- Produces: `digest_email(payloads, scan: AlertScan, base_url: str) -> EmailParts`

- [ ] **Step 1: Write failing tests**
  - `test_digest_email_badges`: a carted card contains `In your cart — check out within ~15 min` and the button `Open on Recreation.gov →`. An uncarted card contains `Not carted — book it yourself` and `Book this site now →`.
  - `test_digest_email_heading_counts`: 2 of 3 carted → `2 of 3 sites are in your Recreation.gov cart`.
  - `test_digest_email_note`: contains `Sign in on Recreation.gov and open your cart to check out. Holds last 15 minutes from when the site was added.`
  - `test_digest_email_escapes_and_is_multipart`: the `<script>` facility is escaped, and the message has a `text/html` part.
  - `test_digest_email_no_old_wording`: `Auto-cart was not attempted` and `[IN CART` are absent.
  - `test_notify_cart_results_sidecar_down_sends_nothing` (in `test_notifier.py`): with `sidecar_available=False`, the patched `send_email_available`, `send_telegram_available`, `send_email_digest` and `send_telegram_digest` are none of them called, and caplog contains `already alerted`.
- [ ] **Step 2:** Run the new tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `digest_email` uses the same shell. It drops the How-this-works box and shows the note above instead.
  - Subject: keep the current `_digest_subject`.
  - `notify_cart_results(sidecar_available=False)` logs `"Sidecar down for scan %s; user was already alerted, skipping cart-results notice"` and returns.
  - `runner.py` doesn't change: it already logs `REASON_SIDECAR_UNAVAILABLE`.
- [ ] **Step 4:** Run `.venv/bin/pytest tests/ -q`. Expected: all PASS.
- [ ] **Step 5: Commit.** Run `git add -A core tests && git commit -m "Restyle the admin cart-results email and stop re-sending the alert when the sidecar is down"`

---

### Task 6: Scan-stopped email

**Files:**
- Modify: `core/alerts.py`: add `scan_stopped_email`
- Modify: `core/notifier.py`: `send_scan_stopped_email(to, scan: AlertScan, settings)` and `notify_scan_stopped`
- Test: `tests/test_alerts.py`, `tests/test_notifier.py` (update the 5 scan-stopped tests: `notify_scan_stopped` now passes an `AlertScan`, so assert with `mocker.ANY` for it)

**Interfaces:**
- Produces: `scan_stopped_email(scan: AlertScan, base_url: str) -> EmailParts`

- [ ] **Step 1: Write failing tests**
  - `test_scan_stopped_email_copy`: subject `Winter trip: no upcoming dates left` (unnamed: `Your scan: no upcoming dates left`). The body contains `has been stopped because all of its search dates are now in the past` and a button `Edit scan →` linking to `…/scans/42/settings`.
  - `test_scan_stopped_email_is_multipart_and_escaped`: a scan name `<b>me</b>` appears escaped in the HTML.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3: Implement** with the shared shell and the standard footer (`CampBuddy is not affiliated with Recreation.gov.`).
- [ ] **Step 4:** Run `.venv/bin/pytest tests/ -q`. Expected: all PASS.
- [ ] **Step 5: Commit.** Run `git add -A core tests && git commit -m "Give the scan-stopped email the same layout"`

---

### Task 7: Final verification + Gmail screenshot

- [ ] **Step 1:** Run `.venv/bin/pytest tests/ --cov=core --cov-report=term-missing -q`. Expected: all PASS, and `core/alerts.py`, `core/email_layout.py` and `core/booking_links.py` have ≥ 90% coverage.
- [ ] **Step 2:** Run `grep -rn "Auto-booking is in progress\|Could not add to cart automatically\|Auto-cart was not attempted" core/`. Expected: no output.
- [ ] **Step 3:** Render `availability_email(...)` for the mockup's 1-site and 3-site examples to HTML files in the scratchpad. Open them with Playwright at 600px and 375px, in light and dark (`emulate_media color_scheme`), and check by eye against the mockup.
- [ ] **Step 4: Ask the user** before sending a real email. On approval, run `python cli.py test-notify <scan_id>` against their SMTP account. The user takes or supplies the Gmail screenshot for the PR.
