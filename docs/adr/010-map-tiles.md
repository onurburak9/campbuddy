# ADR 010: Map tiles from OpenFreeMap, drawn with MapLibre

**Date:** 2026-12-22
**Status:** Accepted (#28). Code: `frontend/src/components/map/`.

## Context

The scan wizard and the scan page show campgrounds on a map (#28). A map needs a drawing library
and somebody's tiles. Campers use CampBuddy at night as much as by day, and the site has one
day/night mode (see `docs/design/README.md`).

## Decision

- **Tiles:** OpenFreeMap's public OpenStreetMap vector tiles. No key, account, cookies or usage limit.
- **Library:** MapLibre GL JS 5.24.1, loaded only when a map is shown (its own ~286 KB gzipped chunk).
- **Look:** our own style in `basemapStyle.ts`, drawn from the `--map-*` design tokens, so it follows
  day and night. The owner picked this over the USGS topo map (option B in the design's mock).

## Alternatives considered

1. **USGS National Map topo tiles.** Public domain, contours and trails, but raster: it can't follow
   night mode, and it's busier under the pins. Still one style file away if we change our minds.
2. **Mapbox or Google Maps.** Need an account, a key and billing.
3. **OpenStreetMap's own tile server.** Its policy allows blocking apps without notice, and it has no
   night look.
4. **Leaflet.** Much smaller, but it can't draw vector tiles in our colors, and two-finger panning
   would be ours to build.

## Consequences

- OpenFreeMap's public instance has no uptime guarantee. If it's down, the map shows the
  "couldn't load" line or blank ground with pins; every list and field still works.
- The provider is named in one file (`basemapStyle.ts`) and the privacy page. Moving to a self-hosted
  OpenFreeMap, or another provider, changes only those.
- Visitors' browsers fetch tiles directly, so OpenFreeMap sees their IP address and the area they view.
  The privacy page says so.
- OpenStreetMap attribution is required and shown on every map.
