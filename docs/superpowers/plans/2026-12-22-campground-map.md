# Campground Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show a scan's campgrounds on a map in the wizard, where you can pick them, and on the scan page, where open sites stand out.

**Architecture:** The API adds nullable coordinates to two existing search responses. Pure functions in `frontend/src/lib/` decide each campground's state, its action and pin grouping. One lazily loaded `CampgroundMap` draws them; the wizard and the scan page each wrap it with their own strip.

**Tech Stack:** FastAPI, pydantic v1, camply 0.34.1; React 18, TypeScript, Tailwind, TanStack Query; `maplibre-gl` 5.24.1; vitest, msw, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-campground-map-design.md`. This plan assumes look A. For look B, only `basemapStyle.ts` changes (one raster source, as `TOPO` in the mock), the `--map-*` tokens go, and the e2e tile stub, ADR 010 and the privacy line name USGS.

## Global Constraints

- `maplibre-gl` is pinned to exactly `5.24.1` and is only ever reached through a dynamic `import()`. The main bundle must not contain it.
- Colors come from design tokens in `frontend/src/index.css`; no hex and no `dark:` in components.
- Tapping a pin never changes the scan. Only the strip's button does.
- Copy is exactly as in the spec's strip table.
- No test reaches the network: tiles are stubbed in Playwright, `maplibre-gl` is mocked in vitest.
- Python tests: in-memory SQLite, camply mocked, run with the main checkout's `.venv`.
- No database change, so no migration.

## Review Focus

- **Zero, missing, text or out-of-range coordinates:** "Not on the map", never a pin at 0,0 (Task 1).
- **A picked campground outside every selected area:** still gets a pin and counts as watched (Task 2).
- **Two campgrounds at the same spot:** both reachable at full zoom through the list (Tasks 3, 4).
- **Old results with no `facility_id`:** ignored by the counts, no crash (Task 6).
- **Day/night switched, or an area added, with the map open:** recolors or refits, keeps the selection (Task 4).

---

### Task 1: Coordinates in the search API

**Files:**
- Modify: `core/services/search.py`, `api/schemas.py`, `frontend/src/api/search.ts`
- Test: `tests/services/test_search.py`, `tests/api/test_search.py`

**Interfaces:**
- Produces (Python): `_coordinates(facility: dict) -> tuple[Optional[float], Optional[float]]`
- Produces (JSON): `latitude: float | null`, `longitude: float | null` on `CoverageCampground`, `NotMonitoredCampground`, `CampgroundResult`
- Produces (TS): the same two fields, `number | null`, on `CoverageCampground` and `CampgroundResult`

- [ ] **Step 1: Write the failing tests**

```python
@pytest.mark.parametrize("lat,lon,expected", [
    (37.7361, -119.5625, (37.7361, -119.5625)),
    ("37.7361", "-119.5625", (37.7361, -119.5625)),
    (0, 0, (None, None)), (37.7, 0, (None, None)), (0, -119.5, (None, None)),
    (None, None, (None, None)), ("", "x", (None, None)),
    (95.0, -119.5, (None, None)), (37.7, -200.0, (None, None)),
    (float("nan"), -119.5, (None, None)),
])
def test_coordinates(lat, lon, expected):
    assert search._coordinates({"FacilityLatitude": lat, "FacilityLongitude": lon}) == expected

def test_coverage_includes_coordinates(ridb_fixture):
    [area] = search.recreation_area_coverage([1076])
    raw = {int(f["FacilityID"]): f for f in load_facilities(1076) if str(f["FacilityID"]).isdigit()}
    for c in area["covered"] + area["not_monitored"]:
        assert (c["latitude"], c["longitude"]) == search._coordinates(raw[c["id"]])
    assert any(c["latitude"] is None for c in area["covered"])  # New Spicer Meadows

def test_resolve_campgrounds_includes_coordinates(mock_provider):
    facility = next(f for f in load_facilities(1076) if f["FacilityID"] == "118995")
    mock_provider.get_ridb_data.return_value = facility
    [result] = search.resolve_campgrounds([118995])
    assert result["latitude"] == facility["FacilityLatitude"]
    assert result["longitude"] == facility["FacilityLongitude"]
    mock_provider.get_ridb_data.assert_called_once_with(path="facilities/118995", params={"full": True})

def test_resolve_campgrounds_skips_one_that_cannot_be_booked(mock_provider):
    facility = next(f for f in load_facilities(1076) if f["FacilityID"] == "245558")
    mock_provider.get_ridb_data.return_value = facility
    assert search.resolve_campgrounds([245558]) == []
```

- [ ] **Step 2: Run them, expect FAIL** (`_coordinates` missing)

Run: `pytest tests/services/test_search.py tests/api/test_search.py -q`

- [ ] **Step 3: Implement**

`_coordinates`: both values must parse, be finite and in range (±90, ±180), and neither may be 0; otherwise `(None, None)`. Leave `_has_location` as it is: it decides which rows are places at all.
`_normalize_campground(facility, raw: Optional[dict] = None)` adds both fields, `None` without `raw`. `_coverage_for_area` adds them to both lists.
`resolve_campgrounds` makes the one request `find_campgrounds(campground_id=...)` makes today, but keeps the raw record: `provider.get_ridb_data(path=f"{RIDBConfig.FACILITIES_API_PATH}/{id}", params={"full": True})`, then `RecreationDotGov._filter_facilities_responses([raw])`, then `RecreationDotGov.process_facilities_responses(facility=...)`. An empty filter result or an exception skips that id, as now.
Schemas: `latitude: Optional[float] = None`, `longitude: Optional[float] = None`.

- [ ] **Step 4: Update existing tests that assert old shapes**

The two `test_resolve_campgrounds_*` tests move from mocking `find_campgrounds` to `get_ridb_data`. Expected dicts from the search fallback gain `"latitude": None, "longitude": None`. TypeScript fixtures that no longer compile gain the two fields.

- [ ] **Step 5: Run, expect PASS**: the Step 1 command, then `cd frontend && npx tsc --noEmit`

- [ ] **Step 6: Commit**: `Return campground coordinates from coverage and resolve (#28)`

### Task 2: What each campground is on the map

**Files:**
- Create: `frontend/src/lib/scanMap.ts`, `frontend/src/hooks/useMapCampgrounds.ts`
- Test: `frontend/src/lib/scanMap.test.ts`

**Interfaces:**
- Consumes: `CoverageSelection` from `lib/coverage.ts`; `AreaCoverage`, `CampgroundResult` from `api/search.ts`
- Produces:

```ts
export type PinKind = "watched" | "available" | "unmonitored";
export interface MapCampground {
  id: number; name: string;
  latitude: number | null; longitude: number | null;
  kind: PinKind;
  area?: string;                            // recreation area name, for the Google Maps search
  reason?: "not_reservable" | "disabled";   // only when unmonitored
}
export type MapAction =
  | { label: string; campgroundIds: number[] }   // the scan's new campground picks
  | null;
type ByArea = Map<number, AreaCoverage> | undefined;

export function watchedCampgroundIds(sel: CoverageSelection, byArea: ByArea): Set<number>;
export function missingCampgroundIds(sel: CoverageSelection, byArea: ByArea): number[];
export function mapCampgrounds(sel: CoverageSelection, byArea: ByArea, resolved: CampgroundResult[]): MapCampground[];
export function isLocated(c: MapCampground): boolean;
export function googleMapsUrl(c: MapCampground): string; // https://www.google.com/maps/search/?api=1&query=<lat,lon | name, area>
export function pinStrip(tapped: MapCampground | null, sel: CoverageSelection, all: MapCampground[]):
  { title: string; text: string; action: MapAction };
// hook: resolves missingCampgroundIds through useResolvedItems(ids, search.resolveCampgrounds)
export function useMapCampgrounds(sel: CoverageSelection, byArea: ByArea): MapCampground[];
```

- [ ] **Step 1: Write the failing tests**

Fixture: area 2991 covers Upper Pines (1), Wawona (2), Tuolumne (3, null coordinates); `not_monitored` has Dardanelle (9, `not_reservable`). `sel(areas, campgrounds, campsites)` builds a selection. `strip(id | null, sel)` calls `pinStrip` with the matching campground.

```ts
it("watches the whole area when nothing is picked", () =>
  expect([...watchedCampgroundIds(sel([2991]), byArea)]).toEqual([1, 2, 3]));
it("watches only the picks once there are any", () =>
  expect([...watchedCampgroundIds(sel([2991], [2]), byArea)]).toEqual([2]));
it("watches the campsites' campgrounds once campsites are picked", () =>
  expect([...watchedCampgroundIds(sel([2991], [2], [{ id: 50, campgroundId: 1 }]), byArea)]).toEqual([1]));
it("keeps a pick from outside every area", () => {
  expect(missingCampgroundIds(sel([2991], [77]), byArea)).toEqual([77]);
  expect(mapCampgrounds(sel([2991], [77]), byArea, [outside77]).find((c) => c.id === 77)?.kind).toBe("watched");
});
it("resolves nothing while an area's coverage is still loading", () =>
  expect(missingCampgroundIds(sel([2991], [2]), undefined)).toEqual([]));
it("lists a campground shared by two areas once", () =>
  expect(mapCampgrounds(sel([2991, 2992]), twoAreasSharing1, []).filter((c) => c.id === 1)).toHaveLength(1));

it.each([
  // tapped, selection, title, text, button label, resulting picks
  [null, sel([2991]), "Watching all 3 campgrounds", "Tap a pin if you only want some of them.", null, null],
  [null, sel([2991], [2]), "Watching 1 of 3", "Tap another pin to add it.", "Watch all 3", []],
  [1, sel([2991]), "Upper Pines", "Watched, with the other 2.", "Watch only this one", [1]],
  [1, sel([2991], [2]), "Upper Pines", "Not picked.", "Watch this one too", [2, 1]],
  [2, sel([2991], [2, 1]), "Wawona", "Watched.", "Stop watching", [1]],
  [2, sel([2991], [2]), "Wawona", "Watched.", "Watch all 3 instead", []],
  [2, sel([], [2]), "Wawona", "Watched.", "Stop watching", []],
  [9, sel([2991]), "Dardanelle", "First come, first served. We can't watch it.", null, null],
  [null, sel([2991], [], [{ id: 50, campgroundId: 1 }]), "Watching 1 campsite", "You picked campsites, so only those are scanned.", null, null],
])("strip for tapped=%s", (tapped, selection, title, text, label, picks) => {
  const s = strip(tapped, selection);
  expect([s.title, s.text, s.action?.label ?? null, s.action?.campgroundIds ?? null]).toEqual([title, text, label, picks]);
});
```

Also assert: with one covered campground, "Watching the only campground here" and no action; a `disabled` campground says "Not open for booking right now. We can't watch it."; with no area and picks, the untapped title is "Watching 2 campgrounds" with no "of".

- [ ] **Step 2: Run, expect FAIL**: `cd frontend && npx vitest run src/lib/scanMap.test.ts`
- [ ] **Step 3: Implement both files.** "of N" and "all N" count bookable campgrounds in the selected areas. With campsites picked, the strip never has an action. `mapCampgrounds` sorts by name.
- [ ] **Step 4: Run, expect PASS**
- [ ] **Step 5: Commit**: `Work out each campground's map state and action (#28)`

### Task 3: Group overlapping pins

**Files:**
- Create: `frontend/src/lib/groupPins.ts`
- Test: `frontend/src/lib/groupPins.test.ts`

**Interfaces:**
- Consumes: `MapCampground`
- Produces:

```ts
export const PIN_RADIUS = 26; // px: closer than this and two pins overlap
export function groupPins<T extends { id: number }>(items: T[], xy: (item: T) => { x: number; y: number }, radius?: number): T[][];
export type PinTone = PinKind | "open";
/** openCounts given: scan page (numbers are open sites). Omitted: wizard (numbers are campgrounds). */
export function pinFace(group: MapCampground[], openCounts?: Map<number, number>): { tone: PinTone; text: string; label: string };
```

- [ ] **Step 1: Write the failing tests**

```ts
it("joins pins closer than the radius and leaves others alone", ...)   // (0,0) (10,0) (100,0) -> [[1,2],[3]]
it("joins pins at the same spot", ...)
it("gives the same groups whatever order the items arrive in", ...)
it("handles an empty list", ...)
```

`pinFace` cases, group → tone, text, label:

| Group | Tone | Text | Label |
|---|---|---|---|
| Upper Pines watched | watched | "" | "Upper Pines, watched" |
| Wawona available | available | "" | "Wawona, not picked" |
| Dardanelle unmonitored | unmonitored | "" | "Dardanelle, can't be booked online" |
| 4 watched | watched | "4" | "4 campgrounds, 4 watched. Zoom in" |
| 1 watched, 3 available | watched | "1/4" | "4 campgrounds, 1 watched. Zoom in" |
| 2 watched, 5 unmonitored | watched | "2" | "7 campgrounds, 2 watched. Zoom in" |
| 3 unmonitored | unmonitored | "3" | "3 campgrounds, none can be booked online. Zoom in" |
| Upper Pines, counts {1: 3} | open | "3" | "Upper Pines, 3 sites open" |
| 2 watched, counts {} | watched | "" | "2 campgrounds, nothing open. Zoom in" |

- [ ] **Step 2: Run, expect FAIL**: `npx vitest run src/lib/groupPins.test.ts`
- [ ] **Step 3: Implement.** Sort by id, then greedily take each remaining pin and everything within `radius` of it.
- [ ] **Step 4: Run, expect PASS**
- [ ] **Step 5: Commit**: `Group overlapping campground pins (#28)`

### Task 4: The map component

**Files:**
- Modify: `frontend/package.json` and lockfile (`npm i -E maplibre-gl@5.24.1`), `frontend/src/index.css`, `frontend/tailwind.config.ts`, `frontend/src/styles/tokens.ts`, `docs/design/app-mockups.html`
- Create in `frontend/src/components/map/`: `CampgroundMap.tsx` (what others import), `MapCanvas.tsx` (default export; the only importer of maplibre and its CSS), `basemapStyle.ts`, `Pin.tsx`
- Test: `frontend/src/components/map/CampgroundMap.test.tsx`

**Interfaces:**
- Consumes: `MapCampground`, `isLocated`, `groupPins`, `pinFace`
- Produces:

```tsx
export interface CampgroundMapProps {
  campgrounds: MapCampground[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  openCounts?: Map<number, number>;
  className?: string;              // sets the height
}
export function CampgroundMap(props: CampgroundMapProps): JSX.Element | null;
```

- [ ] **Step 1: Add the tokens**, identical in `index.css` and `app-mockups.html`

| Token | Day | Night |
|---|---|---|
| `--map-land` | `#f1f2ea` | `#1a2342` |
| `--map-park` | `#dfeed6` | `#1c3345` |
| `--map-wood` | `#c3dbb9` | `#234340` |
| `--map-water` | `#93c7ea` | `#3a6fa0` |
| `--map-road` | `#ffffff` | `#66739c` |
| `--map-road-edge` | `#b3b9a6` | `#222d50` |
| `--pin` | `#2e6f40` | same, so defined once |
| `--pin-off` | `#6d776f` | same, so defined once |

Add a "Map" group to `TOKEN_GROUPS` and Tailwind colors `pin` and `pin-off`. Run `npx vitest run src/styles`, expect PASS.

- [ ] **Step 2: Write the failing component tests**

`vi.mock("maplibre-gl")` with a fake `Map` (`project` returns `{x: lng * 1000, y: lat * 1000}`; records `fitBounds`, `setStyle`, `remove`; `on` stores handlers) and a fake `Marker` that appends its element to the document.

```tsx
it("draws a named button per located campground and calls onSelect", ...)      // click "Upper Pines, watched" -> onSelect(1)
it("marks the selected pin with aria-pressed", ...)
it("lists campgrounds without a location under the map, and they select too", ...) // text "Not on the map:"
it("renders nothing when no campground has a location", ...)                    // container is empty, maplibre never constructed
it("zooms to a joined pin's members, and selects nothing", ...)                // fitBounds called, onSelect not
it("lists a joined pin's members when already at full zoom", ...)              // getZoom() = 14 -> buttons with both names
it("refits when the set of campgrounds changes, not when the selection does", ...)
it("restyles on a day/night switch without rebuilding", ...)                   // setStyle once, Map constructed once
it("says so when the map can't start", ...)                                    // constructor throws -> "The map couldn't load. Everything else here still works."
it("removes the map on unmount", ...)
```

- [ ] **Step 3: Run, expect FAIL**: `npx vitest run src/components/map`

- [ ] **Step 4: Implement**

`CampgroundMap` wraps `lazy(() => import("./MapCanvas"))` in `Suspense` (a `bg-muted-bg` box of the same height, so nothing jumps) and a small error boundary that shows the fallback line. The "Not on the map" list sits outside the boundary, so it survives a failure.
`MapCanvas` options: `maxZoom: 14`, `cooperativeGestures: true`, `attributionControl: { compact: false }`, zoom buttons without a compass, `fitBounds` padding 44 and `maxZoom: 12`. Pins are `createPortal`ed into marker elements, 32 px hit area. Groups are recomputed on `zoomend`, `resize` and when the data changes, starting right after construction rather than on `load`, so pins show even if tiles don't.
`basemapStyle(token: (name: string) => string): StyleSpecification` copies the layers in the mock's `style()`: tiles `https://tiles.openfreemap.org/planet`, glyphs `https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf`. Park names come from Point features only, or they repeat once per tile. Read tokens with `getComputedStyle`; get the mode from the existing `ModeContext`.

- [ ] **Step 5: Run, expect PASS**, then `npx tsc --noEmit && npm run build`. Expected: maplibre is in its own chunk, and the main `index-*.js` grows by less than 5 KB gzipped against `main`.
- [ ] **Step 6: Commit**: `Add the campground map component (#28)`

### Task 5: The map in the wizard

**Files:**
- Create: `frontend/src/components/scans/WizardMap.tsx`, `frontend/src/components/map/MapStrip.tsx`
- Modify: `frontend/src/components/scans/ScanForm.tsx` (`ProviderSitesFields`), `frontend/e2e/support/app.ts`
- Test: `frontend/src/components/scans/WizardMap.test.tsx`, `frontend/e2e/campground-map.spec.ts`

**Interfaces:**
- Consumes: `useMapCampgrounds`, `pinStrip`, `CampgroundMap`
- Produces:

```tsx
export function MapStrip(props: { title: string; text: string; mapsUrl?: string; children?: ReactNode }): JSX.Element; // aria-live="polite"
export function WizardMap(props: {
  selection: CoverageSelection;
  byArea: Map<number, AreaCoverage> | undefined;
  onPick: (campgrounds: { id: number; name: string }[]) => void;
}): JSX.Element | null;
```

- [ ] **Step 1: Write the failing component tests** (mock `../map/CampgroundMap` with plain buttons)

```tsx
it("changes nothing when a pin is tapped", ...)                    // onPick not called; strip shows the name
it("narrows to one from the button", ...)                          // onPick([{ id: 1, name: "Upper Pines" }])
it("links a tapped campground to Google Maps in a new tab", ...)      // target _blank, rel "noopener noreferrer"; no link on the summary
it("keeps the names of existing picks when adding one", ...)
it("goes back to the whole area with Watch all 3", ...)            // onPick([])
it("forgets the tapped pin when its area is removed", ...)         // strip returns to the summary
it("shows a key only for the kinds of pin on the map", ...)
```

- [ ] **Step 2: Run, expect FAIL**
- [ ] **Step 3: Implement.** In `ProviderSitesFields`, build the selection once and give it to both `effectiveCoverage` and `WizardMap`, placed right after `AreaCoverageList`. `onPick` is `(items) => set("campgroundIds", items)`. Map height `h-[340px]`. Render nothing if no campground is located.
- [ ] **Step 4: Run, expect PASS**, plus the existing `ScanForm`, `SettingsTab` and `ScanWizardPanel` tests
- [ ] **Step 5: Write the e2e test**

In `mockApi`, stub `https://tiles.openfreemap.org/**`: the `planet` request returns `{ tilejson: "3.0.0", tiles: ["https://tiles.openfreemap.org/t/{z}/{x}/{y}.pbf"], minzoom: 0, maxzoom: 14 }`; everything else returns 204. The test: add Yosemite by ID, tap "Wawona, watched", see "Watched, with the other 2.", press **Watch only this one**, expect `coverage-total` to say "1 campground", finish the wizard, and expect the POST body's `campground_ids` to equal `[232446]`. Repeat the pick at 390 px wide and assert no horizontal overflow.

- [ ] **Step 6: Run**: `npx playwright test campground-map scan-wizard`. Expected: PASS. If headless Chromium in CI has no WebGL, add `--enable-unsafe-swiftshader` to `launchOptions.args`.
- [ ] **Step 7: Commit**: `Pick campgrounds on a map in the scan wizard (#28)`

### Task 6: The map on the scan page

**Files:**
- Create: `frontend/src/components/scans/ScanMapCard.tsx`, `frontend/src/hooks/useScanSelection.ts`
- Modify: `OverviewTab.tsx`, `ConfigCard.tsx`, `ResultsTab.tsx` (all in `frontend/src/components/scans/`), `frontend/src/lib/scanRoutes.ts`
- Test: `ScanMapCard.test.tsx`, `ResultsTab.test.tsx`, `lib/scanRoutes.test.ts`, `e2e/campground-map.spec.ts`

**Interfaces:**
- Consumes: `useMapCampgrounds`, `CampgroundMap`, `MapStrip`
- Produces:

```ts
export function useScanSelection(scan: Scan): CoverageSelection;             // lifted out of ConfigCard, which now uses it
export function openCountsByCampground(results: ScanResult[]): Map<number, number>; // in lib/scanMap.ts
export function campgroundResultsPath(scanId: number, campgroundId: number): string; // `${scanPath(id, "results")}?campground=${id}`
export function ScanMapCard(props: { scan: Scan; results: ScanResult[] }): JSX.Element | null;
```

- [ ] **Step 1: Write the failing tests**

```tsx
// openCountsByCampground: counts only is_available rows, counts a campsite once even with several
// open date ranges, and ignores a null or non-numeric facility_id
// ScanMapCard
it("shows only watched campgrounds", ...)                               // the unmonitored one is absent
it("starts on the campground with the newest open site", ...)          // strip: "Upper Pines", "3 sites open now"
it("links to that campground's results", ...)                          // href "/scans/22/results?campground=232447"
it("says nothing is open and offers no link otherwise", ...)           // "Nothing open right now."
it("renders nothing when no campground is located", ...)
// ResultsTab
it("filters to ?campground= in both views, with a chip to clear it", ...)
it("ignores a ?campground= that matches no result", ...)               // all results shown, no chip
```

- [ ] **Step 2: Run, expect FAIL**: `npx vitest run src/components/scans src/lib`
- [ ] **Step 3: Implement.** Heading "Where we're looking", map height `h-[280px]`, placed after `OpenSitePanel`. With nothing open, no pin starts selected and the strip says "Watching 4 campgrounds" and "Nothing open right now." "See open sites" uses `buttonClasses` in its secondary look, because the open-site panel already has the page's one campfire button. In Results, the filter lives in the URL (`useSearchParams`) and the chip reads "Upper Pines ×", labeled "Show all campgrounds".
- [ ] **Step 4: Run, expect PASS**
- [ ] **Step 5: Extend the e2e test**: open scan 22 with one Upper Pines result, tap "Upper Pines, 1 site open", follow the link, and see only that campground's site.
- [ ] **Step 6: Commit**: `Show where a scan is looking, and what's open, on a map (#28)`

### Task 7: Docs, privacy and the look check

**Files:**
- Create: `docs/adr/010-map-tiles.md`
- Modify: `frontend/src/components/landing/PrivacyPage.tsx`, `ARCHITECTURE.md`, the spec's Status line

- [ ] **Step 1: Write ADR 010**: choice, the spec's alternatives, consequences (no uptime guarantee; OpenFreeMap can be self-hosted, or swapped in `basemapStyle.ts` alone).
- [ ] **Step 2: Privacy page.** Add under "Who we share it with": "Maps are drawn with tiles from OpenFreeMap. Your browser fetches them directly, so OpenFreeMap sees your IP address and the area you're looking at, but not your account or your scans." Update "Last updated".
- [ ] **Step 3: Run everything once**: `pytest tests/ -q`; `npx tsc --noEmit`; `npm test`; `npm run test:e2e`.
- [ ] **Step 4: Look at it with real data.** Run the API and frontend locally. Screenshot Yosemite and Stanislaus in the wizard and a scan page, day and night, at 1280 and 390 px. Check: pins readable, no overlap with the zoom buttons, attribution visible, labels not repeated. Run `fresh-critic` once.
- [ ] **Step 5: Commit, push and open the PR** with `Closes #28` and the screenshots. Merging deploys, so that waits for the owner.
