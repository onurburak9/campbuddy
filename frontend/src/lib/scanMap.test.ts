import { describe, expect, it } from "vitest";
import type { AreaCoverage, CampgroundResult } from "../api/search";
import type { ScanResult } from "../types";
import type { CoverageSelection } from "./coverage";
import {
  googleMapsUrl, isLocated, openCountsByCampground, mapCampgrounds, missingCampgroundIds, pinStrip, watchedCampgroundIds,
} from "./scanMap";

const YOSEMITE: AreaCoverage = {
  rec_area_id: 2991,
  covered: [
    { id: 1, name: "Upper Pines", latitude: 37.7361, longitude: -119.5625 },
    { id: 2, name: "Wawona", latitude: 37.573, longitude: -119.665 },
    { id: 3, name: "Tuolumne Horse", latitude: null, longitude: null },
  ],
  not_monitored: [
    { id: 9, name: "Dardanelle", reason: "not_reservable", latitude: 38.3, longitude: -119.8 },
    { id: 8, name: "Closed Creek", reason: "disabled", latitude: 38.4, longitude: -119.9 },
  ],
};
const byArea = new Map([[2991, YOSEMITE]]);
const OUTSIDE: CampgroundResult = {
  id: 77, name: "Acorn", recreation_area: "New Hogan Lake, CA", recreation_area_id: 476,
  latitude: 38.17, longitude: -120.8,
};

function sel(
  recAreaIds: number[],
  campgroundIds: number[] = [],
  campsites: CoverageSelection["campsites"] = [],
): CoverageSelection {
  return { recAreaIds, campgroundIds, campsites };
}

function strip(tappedId: number | null, selection: CoverageSelection, areas = byArea, resolved: CampgroundResult[] = []) {
  const all = mapCampgrounds(selection, areas, resolved);
  return pinStrip(all.find((c) => c.id === tappedId) ?? null, selection, all);
}

describe("what a scan watches", () => {
  it("is the whole area when nothing is picked", () => {
    expect([...watchedCampgroundIds(sel([2991]), byArea)]).toEqual([1, 2, 3]);
  });
  it("is only the picks once there are any", () => {
    expect([...watchedCampgroundIds(sel([2991], [2]), byArea)]).toEqual([2]);
  });
  it("is the campsites' campgrounds once campsites are picked", () => {
    expect([...watchedCampgroundIds(sel([2991], [2], [{ id: 50, campgroundId: 1 }]), byArea)]).toEqual([1]);
  });
});

describe("mapCampgrounds", () => {
  it("says which campgrounds are watched, available or can't be", () => {
    const kinds = Object.fromEntries(mapCampgrounds(sel([2991], [2]), byArea, []).map((c) => [c.name, c.kind]));
    expect(kinds).toEqual({
      "Closed Creek": "unmonitored", Dardanelle: "unmonitored",
      "Tuolumne Horse": "available", "Upper Pines": "available", Wawona: "watched",
    });
  });
  it("keeps a pick from outside every area", () => {
    expect(missingCampgroundIds(sel([2991], [77]), byArea)).toEqual([77]);
    expect(mapCampgrounds(sel([2991], [77]), byArea, [OUTSIDE]).find((c) => c.id === 77)).toMatchObject({
      kind: "watched", area: "New Hogan Lake, CA",
    });
  });
  it("looks up the campground of a picked campsite", () => {
    expect(missingCampgroundIds(sel([], [], [{ id: 50, campgroundId: 77 }, { id: 51, campgroundId: null }]), undefined)).toEqual([77]);
  });
  it("looks nothing up while an area's coverage is still loading", () => {
    expect(missingCampgroundIds(sel([2991], [2]), undefined)).toEqual([]);
  });
  it("ignores a looked-up campground that is no longer picked", () => {
    expect(mapCampgrounds(sel([2991]), byArea, [OUTSIDE]).some((c) => c.id === 77)).toBe(false);
  });
  it("lists a campground shared by two areas once", () => {
    const shared = new Map([...byArea, [2992, { ...YOSEMITE, rec_area_id: 2992 }] as const]);
    expect(mapCampgrounds(sel([2991, 2992]), shared, []).filter((c) => c.id === 1)).toHaveLength(1);
  });
  it("knows which campgrounds have a location", () => {
    expect(mapCampgrounds(sel([2991]), byArea, []).filter((c) => !isLocated(c)).map((c) => c.name)).toEqual(["Tuolumne Horse"]);
  });
});

describe("pinStrip", () => {
  const site = [{ id: 50, campgroundId: 1 }];
  it.each([
    [null, sel([2991]), "Watching all 3 campgrounds", "Tap a pin if you only want some of them.", null, null],
    [null, sel([2991], [2]), "Watching 1 of 3", "Tap another pin to add it.", "Watch all 3", []],
    [1, sel([2991]), "Upper Pines", "Watched, along with 2 others.", "Watch only this one", [1]],
    [1, sel([2991], [2]), "Upper Pines", "Not watched.", "Watch this one too", [2, 1]],
    [2, sel([2991], [2, 1]), "Wawona", "Watched.", "Stop watching", [1]],
    [2, sel([2991], [2]), "Wawona", "The only campground this scan watches.", "Watch all 3 instead", []],
    [9, sel([2991]), "Dardanelle", "First come, first served. We can't watch it.", null, null],
    [8, sel([2991]), "Closed Creek", "Not open for booking right now. We can't watch it.", null, null],
    [null, sel([2991], [], site), "Watching 1 campsite", "You picked campsites, so only those are scanned.", null, null],
    [1, sel([2991], [], site), "Upper Pines", "You picked campsites, so only those are scanned.", null, null],
  ])("tapped %s with %j", (tapped, selection, title, text, label, picks) => {
    const s = strip(tapped, selection);
    expect([s.title, s.text, s.action?.label ?? null, s.action?.campgroundIds ?? null]).toEqual([title, text, label, picks]);
  });

  it("can stop watching the last pick when there is no area to fall back to", () => {
    const s = strip(77, sel([], [77]), undefined, [OUTSIDE]);
    expect([s.text, s.action]).toEqual(["The only campground this scan watches.", { label: "Stop watching", campgroundIds: [] }]);
  });
  it("says so when no campground in the area can be booked online", () => {
    const firstCome = new Map([[2991, { rec_area_id: 2991, covered: [], not_monitored: YOSEMITE.not_monitored }]]);
    expect(strip(null, sel([2991]), firstCome)).toEqual({
      title: "Nothing here to watch", text: "None of these campgrounds can be booked online.", action: null,
    });
  });
  it("can remove a pick that turned out not to be bookable", () => {
    expect(strip(9, sel([2991], [2, 9])).action).toEqual({ label: "Remove it", campgroundIds: [2] });
  });
  it("counts picks alone when there is no area", () => {
    const s = strip(null, sel([], [77]), undefined, [OUTSIDE]);
    expect([s.title, s.text, s.action]).toEqual(["Watching 1 campground", "", null]);
  });
  it("doesn't say 1 of 3 when a pick is outside the area", () => {
    expect(strip(null, sel([2991], [2, 77]), byArea, [OUTSIDE]).title).toBe("Watching 2 campgrounds");
  });
  it("offers nothing to narrow in an area with one campground", () => {
    const one = new Map([[2991, { ...YOSEMITE, covered: [YOSEMITE.covered[0]], not_monitored: [] }]]);
    expect(strip(null, sel([2991]), one)).toEqual({ title: "Watching the only campground here", text: "", action: null });
    expect(strip(1, sel([2991]), one)).toEqual({ title: "Upper Pines", text: "Watched.", action: null });
  });
});

describe("openCountsByCampground", () => {
  const r = (o: Partial<ScanResult>) => ({ campsite_id: "1", facility_id: "1", is_available: true, ...o }) as ScanResult;
  it("counts open campsites per campground", () => {
    const counts = openCountsByCampground([
      r({}), r({ campsite_id: "2" }), r({ campsite_id: "3", is_available: false }), r({ campsite_id: "9", facility_id: "7" }),
    ]);
    expect([...counts]).toEqual([[1, 2], [7, 1]]);
  });
  it("counts a campsite once when it's open on several dates", () => {
    expect(openCountsByCampground([r({}), r({})]).get(1)).toBe(1);
  });
  it("skips results with no usable campground id", () => {
    expect(openCountsByCampground([r({ facility_id: null }), r({ facility_id: "abc" })]).size).toBe(0);
  });
});

describe("googleMapsUrl", () => {
  const [upperPines, horse] = ["Upper Pines", "Tuolumne Horse"].map(
    (name) => mapCampgrounds(sel([2991]), byArea, []).find((c) => c.name === name)!,
  );
  it("points at the exact spot", () => {
    expect(googleMapsUrl(upperPines)).toBe("https://www.google.com/maps/search/?api=1&query=37.7361%2C-119.5625");
  });
  it("searches by name and area when there is no location", () => {
    expect(googleMapsUrl({ ...horse, area: "Yosemite National Park" })).toBe(
      "https://www.google.com/maps/search/?api=1&query=Tuolumne%20Horse%2C%20Yosemite%20National%20Park",
    );
    expect(googleMapsUrl(horse)).toBe("https://www.google.com/maps/search/?api=1&query=Tuolumne%20Horse");
  });
});
