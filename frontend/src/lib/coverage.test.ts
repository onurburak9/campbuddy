import { describe, it, expect } from "vitest";
import { effectiveCoverage, isDayUse } from "./coverage";
import type { AreaCoverage } from "../api/search";

// Shapes mirror GET /search/recreation-areas/coverage for Yosemite (2991) and
// Stanislaus (1076), trimmed to a few campgrounds each.
const YOSEMITE: AreaCoverage = {
  rec_area_id: 2991,
  covered: [{ id: 232447, name: "Upper Pines" }, { id: 232450, name: "Lower Pines" }, { id: 232446, name: "Wawona" }],
  not_monitored: [],
};
const STANISLAUS: AreaCoverage = {
  rec_area_id: 1076,
  covered: [{ id: 232254, name: "Pinecrest" }, { id: 118995, name: "Pinecrest Day Use Area" }],
  not_monitored: [{ id: 245558, name: "Dardanelle Campground", reason: "not_reservable" }],
};
const BOTH = new Map([[2991, YOSEMITE], [1076, STANISLAUS]]);

const site = (id: number, campgroundId: number | null) => ({ id, campgroundId });

describe("effectiveCoverage — every combination of levels", () => {
  it("nothing selected", () => {
    const c = effectiveCoverage({ recAreaIds: [], campgroundIds: [], campsites: [] }, BOTH);
    expect(c.level).toBeNull();
    expect(c.count).toBeNull();
  });

  it("area only: polls every covered campground", () => {
    const c = effectiveCoverage({ recAreaIds: [2991], campgroundIds: [], campsites: [] }, BOTH);
    expect(c.level).toBe("campground");
    expect(c.count).toBe(3);
    expect(c.areas.get(2991)).toEqual({ kind: "full", coverage: YOSEMITE });
  });

  it("campground only", () => {
    const c = effectiveCoverage({ recAreaIds: [], campgroundIds: [232447], campsites: [] }, BOTH);
    expect(c.level).toBe("campground");
    expect(c.count).toBe(1);
    expect(c.skippedCampgroundIds).toEqual([]);
  });

  it("campsite only", () => {
    const c = effectiveCoverage({ recAreaIds: [], campgroundIds: [], campsites: [site(88, 232447)] }, BOTH);
    expect(c.level).toBe("campsite");
    expect(c.count).toBe(1);
  });

  it("area + campground inside it: narrowed, not skipped", () => {
    const c = effectiveCoverage({ recAreaIds: [2991], campgroundIds: [232447], campsites: [] }, BOTH);
    expect(c.count).toBe(1);
    expect(c.areas.get(2991)).toEqual({ kind: "narrowed", to: "campground", ids: [232447] });
  });

  it("area + campsite inside it", () => {
    const c = effectiveCoverage({ recAreaIds: [2991], campgroundIds: [], campsites: [site(88, 232447)] }, BOTH);
    expect(c.level).toBe("campsite");
    expect(c.areas.get(2991)).toEqual({ kind: "narrowed", to: "campsite", ids: [88] });
  });

  it("campground + campsite inside it", () => {
    const c = effectiveCoverage({ recAreaIds: [], campgroundIds: [232447], campsites: [site(88, 232447)] }, BOTH);
    expect(c.level).toBe("campsite");
    expect(c.count).toBe(1);
    expect(c.skippedCampgroundIds).toEqual([]);
  });

  it("area + campground + campsite: campsites win", () => {
    const c = effectiveCoverage({ recAreaIds: [2991], campgroundIds: [232447], campsites: [site(88, 232447)] }, BOTH);
    expect(c.level).toBe("campsite");
    expect(c.count).toBe(1);
    expect(c.areas.get(2991)).toEqual({ kind: "narrowed", to: "campsite", ids: [88] });
  });
});

describe("effectiveCoverage — what narrowing drops", () => {
  it("two areas + one campground from area A: B is skipped", () => {
    const c = effectiveCoverage({ recAreaIds: [2991, 1076], campgroundIds: [232447], campsites: [] }, BOTH);
    expect(c.areas.get(2991)).toEqual({ kind: "narrowed", to: "campground", ids: [232447] });
    expect(c.areas.get(1076)).toEqual({ kind: "skipped" });
  });

  it("two campgrounds + one campsite from campground A: B is skipped", () => {
    const c = effectiveCoverage(
      { recAreaIds: [2991], campgroundIds: [232447, 232450], campsites: [site(88, 232447)] },
      BOTH,
    );
    expect(c.skippedCampgroundIds).toEqual([232450]);
  });

  it("an area with no picked campsite in it is skipped at the campsite level", () => {
    const c = effectiveCoverage({ recAreaIds: [2991, 1076], campgroundIds: [], campsites: [site(88, 232447)] }, BOTH);
    expect(c.areas.get(1076)).toEqual({ kind: "skipped" });
  });
});

describe("effectiveCoverage — unknowns never produce a warning", () => {
  it("area coverage not loaded: unknown, no count", () => {
    const c = effectiveCoverage({ recAreaIds: [2991], campgroundIds: [], campsites: [] }, undefined);
    expect(c.areas.get(2991)).toEqual({ kind: "unknown" });
    expect(c.count).toBeNull();
  });

  it("area coverage not loaded while narrowing: unknown, not skipped", () => {
    const c = effectiveCoverage({ recAreaIds: [1076], campgroundIds: [232447], campsites: [] }, new Map());
    expect(c.areas.get(1076)).toEqual({ kind: "unknown" });
    expect(c.count).toBe(1);
  });

  it("a campsite whose campground isn't known yet doesn't mark campgrounds skipped", () => {
    const c = effectiveCoverage(
      { recAreaIds: [], campgroundIds: [232447, 232450], campsites: [site(88, null)] },
      BOTH,
    );
    expect(c.skippedCampgroundIds).toEqual([]);
  });
});

describe("effectiveCoverage — counting", () => {
  it("counts a campground shared by two areas once, as camply does", () => {
    const overlap: AreaCoverage = { rec_area_id: 9, covered: [{ id: 232447, name: "Upper Pines" }], not_monitored: [] };
    const c = effectiveCoverage(
      { recAreaIds: [2991, 9], campgroundIds: [], campsites: [] },
      new Map([[2991, YOSEMITE], [9, overlap]]),
    );
    expect(c.count).toBe(3);
  });

  it("counts duplicate picks once", () => {
    const c = effectiveCoverage({ recAreaIds: [], campgroundIds: [232447, 232447], campsites: [] }, BOTH);
    expect(c.count).toBe(1);
  });
});

describe("isDayUse", () => {
  it.each([["Pinecrest Day Use Area", true], ["PINECREST DAY USE AREA", true], ["Pinecrest", false]])(
    "%s → %s",
    (name, expected) => expect(isDayUse(name)).toBe(expected),
  );
});
