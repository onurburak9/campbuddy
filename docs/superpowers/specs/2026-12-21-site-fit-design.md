# Why this site fits (site preferences)

**Date:** 2026-12-21
**Status:** Backend built. The scan wizard step is not built yet.
**Roadmap:** first step of "Smart site judgments" in `docs/product/roadmap.md`.

## Problem

An alert says a site is open, not whether it suits this camper. With many sites in one alert, the
camper opens each Recreation.gov page to check shade, water and parking while someone faster books
it. When auto-hold is capped (`CART_ADD_MAX_SITES`), it holds the first sites camply returned, not
the best ones.

## What it does

A scan may carry `site_preferences`, each `"must"` or `"nice"`:

```json
{"shade": "must", "water": "nice", "drive_in": "nice"}
```

| Key | Read from | Has | No |
|---|---|---|---|
| `shade` | `Shade` | shade / full shade / partial shade | shade |
| `water` | `Proximity to Water`, `Waterfront Sites`, `Lake Access`, `Beach Access` | riverfront, lakefront, ... | water nearby |
| `level` | `Driveway Grade` | (nearly) level driveway | level driveway (moderate grade) |
| `drive_in` | `Site Access` | drive-in parking | drive-in parking (walk-in site) |
| `pets` | `Pets Allowed` | pets allowed | pets |
| `electric` | `Electric Hookup`, `Electricity Hookup`, `Electricity` | electric hookup | electric hookup |

Each open site gets up to two lines in the email, plain-text email and Telegram alert:

```
Site 31 · Has: shade, riverfront, nearly level driveway
Site 14 · Has: lakefront
          No: drive-in parking (walk-in site)
```

The runner orders sites best fit first. That order drives the alert and, when auto-hold is capped,
which sites get held.

## Rules

1. **Never hide an opening.** A site that misses a "must" is still alerted, listed last.
2. **Say only what the data says.** A blank or unrecognised attribute is unknown: it isn't
   mentioned and neither helps nor hurts the site.
3. **Rank on what matched.** Sites that miss a "must" go last, then most matched weight first
   (must 2, nice 1), then least missed. A share-of-known score was tried first and ranked a site
   with one known match above a well-documented site that matched more.
4. **No preferences, no change.** A scan without `site_preferences` sends exactly today's alerts,
   in today's order.

## What the data looks like

Checked against `api/search/campsites` for 10 campgrounds (about 1,400 sites) on 2026-12-21:

- `Shade` is almost always `Yes` (1,007), rarely `Full` (37), never `Partial`. So "Yes" means
  shade of unknown degree, and there is no full-shade preference.
- `Driveway Grade` is `Slight`, `Moderate`, `Severe` or `N/A`. It describes the driveway, not the
  tent pad, so the alert says "level driveway", not "flat pad".
- `Site Access` is `Drive-In`, `Drive In`, `Walk-In` or `Hike-In`, and varies within a campground.
- `Proximity to Water` is filled in for few sites. `Water Hookup` and `Water Spigot` are taps, not
  water nearby, and are ignored.
- Some attributes are flags whose value repeats the name (`"Pets Allowed": "Pets Allowed"`).
- `Electric Heating` (cabins) is not a hookup.
- Pets are allowed almost everywhere, so `pets` mostly matters as a "must" for the few sites that
  say No.

Accessibility and campfires were left out: few sites say anything that tells them apart.

## Changes

| Where | What |
|---|---|
| `core/site_fit.py` | New. Reads attributes, judges a site, writes the lines, sort key. |
| `db/models.py` + migration `c65fb9763726` | `scans.site_preferences` JSON, nullable. Additive, no backfill. |
| `core/alerts.py` | `NotificationPayload.fit_reasons`, shown under the site name. |
| `core/runner.py` | Judges each queued site when the scan has preferences; sorts new and retry items best fit first. |
| `api/schemas.py`, `core/services/scans.py` | `site_preferences` on create, update and response, validated against the known keys. |
| `cli.py`, `config/scans.yaml.example` | `site_preferences` accepted in `scans.yaml`. |

## Not built yet

- **Scan wizard step** ("What matters at the site?", chips tappable to "must"). Until then,
  preferences are set through the API or `scans.yaml`. Only offer it for Recreation.gov scans;
  other providers return no attributes.
- **Reason lines on the results tab.** The verdict is computed per alert, not stored.
