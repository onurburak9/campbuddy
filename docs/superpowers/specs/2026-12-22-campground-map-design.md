# Campground map in the scan wizard and on the scan page

**Date:** 2026-12-22
**Status:** Built (#28). Map look A, plus a Google Maps link. ADR: `docs/adr/010-map-tiles.md`.
**Issue:** #28
**Mock:** `assets/2026-12-22-campground-map-mock.html` (open in a browser; the pins work)

## Why

You pick "Yosemite" and get a list of 16 names. Unless you already know the park, you can't tell that
Upper Pines is in the Valley and Tuolumne Meadows is an hour away. When a site opens, the alert has
the same gap: a name, not a place. A map answers "where is that?" in both spots.

**Works if:** someone who doesn't know the park can narrow a scan to the campgrounds near where they
want to be, without leaving CampBuddy, and always knows how many campgrounds the scan will poll.

## In the wizard (and Settings > Edit, which shares the fields)

The map appears under the Recreation Areas field once there is something to show. The coverage
lists and the Campgrounds field stay, and the map and that field stay in sync.

| Pin | Meaning |
|---|---|
| Green, filled | Watched: this scan polls it |
| White, green ring | Bookable, but not watched |
| Small, gray | Can't be booked online, so we can't watch it |

Tapping a pin never changes the scan. It fills a strip under the map with the name, its state and
one button. This matters because picking any campground replaces the whole area
(`lib/coverage.ts`): a bare tap would silently go from 16 campgrounds to 1.

| Situation | Strip text | Button |
|---|---|---|
| Nothing tapped, whole area watched | **Watching all 16 campgrounds** Tap a pin if you only want some of them. | none |
| Nothing tapped, some picked | **Watching 2 of 16** Tap another pin to add it. | Watch all 16 |
| Tapped, whole area watched | **Upper Pines** Watched, along with 15 others. | Watch only this one |
| Tapped, some picked, not this one | **Wawona** Not watched. | Watch this one too |
| Tapped, picked with others | **Wawona** Watched. | Stop watching |
| Tapped, the only pick, area selected | **Wawona** The only campground this scan watches. | Watch all 16 instead |
| Tapped, the only pick, no area | **Wawona** The only campground this scan watches. | Stop watching |
| Tapped, not bookable | **Dardanelle** First come, first served. We can't watch it. | none |
| Tapped, `disabled` on Recreation.gov | **Name** Not open for booking right now. We can't watch it. | none |
| Campsites picked | **Watching 2 campsites** You picked campsites, so only those are scanned. | none |

## On the scan page (Overview)

A "Where we're looking" card between the open-site panel and the 14-day graphs. It shows only what
the scan watches. A campground with open sites is orange with the number of sites open now; the
others are green. Tapping an orange pin gives "3 sites open now" and **See open sites**, which opens
Results filtered to that campground (`/scans/22/results?campground=232447`) with a chip to clear it.

## Rules for both

- **Google Maps link:** once a campground is tapped, the strip has a small "Google Maps" link that opens
  in a new tab. It uses the exact coordinates, or the name and recreation area when there are none, so
  it works for every campground, bookable or not.
- **Overlapping pins** join into one showing how many campgrounds it holds, or "1/4" when only one of
  four bookable ones is watched. Campgrounds that can't be booked never count in it. On the scan page
  the number is always open sites. Tapping a joined pin zooms in; at full zoom it lists its members.
- **Campgrounds with no location** are listed as "No location from Recreation.gov: ..." and work like pins. In a live
  sample of four areas on 2026-12-22, 8 of 111 polled campgrounds had none (2 of Yosemite's 16).
- **No located campground at all:** no map.
- **The map can't load** (blocked, no WebGL): one line, "The map couldn't load. Everything else here
  still works." The page's lists and fields are unaffected.
- **Phones:** one finger scrolls the page, two move the map.
- **Keyboard and screen readers:** every pin is a button named "Upper Pines, watched". The strip is
  a live region. Color is always paired with text.

## Data

Recreation.gov's facility record has `FacilityLatitude` and `FacilityLongitude`; missing means 0.
camply's `CampgroundFacility.coordinates` exists but is never filled, so we read the raw record.

- `GET /search/recreation-areas/coverage` and `GET /search/campgrounds/resolve` add nullable
  `latitude` and `longitude`. No new endpoint, table or migration. RIDB requests don't increase.
- Open counts come from the results the Overview already loads, matched on `facility_id`.

## Approaches

**Map look (the owner picked A).** Both use MapLibre, about 280 KB gzipped and loaded only when a map
shows, so the choice is one style file.
- **A. CampBuddy map (recommended):** OpenFreeMap vector tiles, drawn in our tokens. Follows day and
  night, and pins stand out. No key or account; no uptime guarantee. No contours.
- **B. Trail map:** USGS topo tiles. Contours, peaks and creeks; public domain, no key. US only (so is
  Recreation.gov). Busier, and stays light at night.
- Leaflet would be about 45 KB for B, but it can't draw A, and two-finger panning would be ours to build.
- Ruled out: Mapbox and Google (account, key, billing); OpenStreetMap's own tile server (may block an
  app without notice, no night look); `react-leaflet` (5.x needs React 19, and its license isn't a standard open one).

**Where the action lives**
- **Strip under the map (chosen):** never clipped, and roomy enough on a phone to say what will happen.
- **Popup on the pin:** covers neighboring pins and clips on phones.
- **Tap toggles directly:** fastest, but hides the "16 becomes 1" jump.

**On the scan page**
- **Overview card (chosen):** visible before anything has been found.
- **A Map view in Results:** Results is empty until something opens, so there'd be nothing to see.

## Not doing

Every US campground on one map (needs our own copy of the list), search by dragging the map, maps of
individual campsites, maps in alert emails, directions, "all except these" picks.

## Builder's calls

- Pins are React buttons inside map markers, so they use our tokens and are testable without WebGL.
- Grouping is a small function of ours: at most a few dozen pins, and the "1/4" label is specific to us.
- Six map colors and two pin colors become design tokens, added to `docs/design/app-mockups.html` too.
- The privacy page gains a line: the map provider sees your IP address and the area you're viewing,
  not your account.
- ADR 010 records the map provider choice.
