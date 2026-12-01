# Rich HTML availability alerts — design

Issue: [#101](https://github.com/onurburak9/campbuddy/issues/101). Size: small change (short design).

## Intent

The availability alert is what CampBuddy delivers. Auto-hold is off the table in production (Recreation.gov's reCAPTCHA blocks automated sign-ins), so the person books the site themselves, and the alert has to get them to **Add to Cart** as fast as possible. Today it is a flat plain-text list whose link drops the dates.

**Goals:** an HTML email with one card and one big button per site, a link that opens the site with the stay dates already selected, an accurate "How this works" section, and a Telegram message and digest/scan-stopped emails that match.

**Non-goals:** click tracking or redirects, changing when alerts are sent or retried (#95), changing auto-book itself.

**Anti-goals:** anything that implies CampBuddy holds or books a site, and links that place a hold on click.

## Live-site findings (verified 2026-11-30, fresh browser profiles)

- `https://www.recreation.gov/camping/campsites/{id}?startDate=MM/DD/YYYY&endDate=MM/DD/YYYY` pre-selects the dates and shows **Add to Cart**. Encoded slashes (`%2F`) work too. ISO dates, `MM-DD-YYYY`, `arrival_dt` and `checkin` are ignored.
- The campground page (`/camping/campgrounds/{id}`) does not take the dates. Links stay per-campsite.
- Signed out, **Add to Cart** opens a sign-in modal on the same page and the dates stay selected.
- The campsite page also reads `book_now=true`, which carts the site automatically once dates are set. **We do not use it.** It is untested signed-in, and it would turn a click on the link into a hold.

## Approaches

1. **Per-site dated link plus dates printed next to the button (chosen).** This is the direct link the issue asks for, and the live check showed it works.
2. Campground link with dates: rejected, because the campground page ignores them.
3. A redirect through CampBuddy that sets the dates in localStorage: rejected. It adds a hop, and the issue puts speed ahead of tracking.

Email layout (agreed via the mockup): one file of string templates in Python, using tables and inline CSS. No templating dependency is added (builder's call; the existing code uses plain strings).

## Decisions

- **Dated link.** Only `recreation.gov/camping/campsites/{id}` URLs get the dates, as `startDate`/`endDate` in `MM/DD/YYYY` via `urlencode`. Any other URL passes through unchanged. `ScanResult.booking_url` stays undated, and the dated link is built when the alert is sent.
- **Email.**
  - It is sent as `multipart/alternative` with plain text first, then HTML.
  - **Header:** "N sites just opened at <campground | K campgrounds>", the scan name, and a link to `APP_BASE_URL/scans/{id}`.
  - **Body:** one card per site, grouped by campground, showing the recreation area, site name and type, dates, and nights. Each card has a **"Book this site now →"** button and the `MM/DD/YYYY – MM/DD/YYYY` dates printed under it.
  - **"How this works":** four points, as in the mockup.
  - **Footer:** why the person got the email (scan name and its windows), a "Pause or edit this scan" link to `/scans/{id}/settings`, and "not affiliated with Recreation.gov".
  - **Markup:**
    - a hidden preheader
    - buttons as a padded `<td>` with a background colour
    - a `prefers-color-scheme: dark` block
    - no external images or JS
- **Escaping.** Every RIDB string (campground, area and site names, site type) goes through `html.escape(..., quote=True)`, `href` values included. Scan names are user input, so they are escaped too.
- **Plain-text part.** It carries the same content, with each link on its own line.
- **Telegram.** Plain text, no `parse_mode`. The order is header, then per site (site, dates, nights, dated link), grouped by campground when there are several. It ends with "👉 Open the link and press Add to Cart now. Cancelled sites go fast." The 4,000-character cutoff is kept.
- **Digest emails (cart results).** **Kept, admin-only.** Auto-book is already admin-gated by `_require_admin_for_autobook`. They get the same layout. Each card shows an "In your cart — check out within ~15 min" badge or "Not carted — book it yourself", and the auto-book wording is rewritten.
- **Scan-stopped email.** Same layout, with an "Edit scan" button to `/scans/{id}/settings`.
- **Copy cleanup.**
  - Remove "Auto-booking is in progress…" from the availability email and from Telegram.
  - Delete the dead single-site `send_email` and `send_telegram` (only tests call them).
- **Bug fix.** When the browser service is down, `notify_cart_results` re-sends the availability email, so the person gets it twice. It will log the skip and send nothing.
- **Kept as is.** The masked email in logs (#98) and the order of sends in `runner.py`.
- **Docs.** Correct the "Do not rely on URL parameters" section in `docs/superpowers/recreation-gov-checkout-flow.md` and the matching line in `ARCHITECTURE.md`. The localStorage note stays, because the sidecar still uses it.

## Left to the builder

- How the templates are split into functions, the exact colour values (taken from the frontend's `forest` palette), and the subject wording, kept close to the current `_available_subject`.
- Test structure, following `docs/agents/testing.md`. The tests must cover:
  - a `<script>`/`&` campground name
  - grouping by campground
  - several sites
  - stays of several nights
  - the plain-text part
  - the scan link built from `APP_BASE_URL`
  - dated vs. non-Recreation.gov URLs
- Existing tests in `tests/test_notifier.py` that check the old wording are updated.

## Acceptance extras

The PR gets a Gmail screenshot of a real rendered email. It needs a real SMTP send, which the user approves first.
