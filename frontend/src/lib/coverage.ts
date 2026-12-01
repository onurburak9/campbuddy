import type { AreaCoverage } from "../api/search";

/**
 * What a scan will actually poll, following camply's rule: only the most
 * specific level picked is used (campsites, else campgrounds, else recreation
 * areas), and the levels are never combined. So picking any campground drops
 * every selected area, and picking any campsite drops every selected
 * campground — including ones that contain none of the picks.
 *
 * Pinned on the backend by the camply contract tests in tests/test_availability.py.
 */

export interface CoverageSelection {
  recAreaIds: number[];
  campgroundIds: number[];
  /** campgroundId is null until the campsite has been resolved. */
  campsites: { id: number; campgroundId: number | null }[];
}

export type AreaStatus =
  | { kind: "full"; coverage: AreaCoverage }
  | { kind: "narrowed"; to: "campground" | "campsite"; ids: number[] }
  | { kind: "skipped" }
  | { kind: "unknown" };

export interface EffectiveCoverage {
  /** Unit of `count`; null when nothing is selected. */
  level: "campground" | "campsite" | null;
  /** Number of campgrounds/campsites polled; null when it can't be known yet. */
  count: number | null;
  areas: Map<number, AreaStatus>;
  /** Picked campgrounds dropped because campsites were picked elsewhere. */
  skippedCampgroundIds: number[];
}

const unique = (ids: number[]) => [...new Set(ids)];

export function effectiveCoverage(
  selection: CoverageSelection,
  coverageByArea: Map<number, AreaCoverage> | undefined,
): EffectiveCoverage {
  const recAreaIds = unique(selection.recAreaIds);
  const campgroundIds = unique(selection.campgroundIds);
  const campsites = selection.campsites.filter((s, i, all) => all.findIndex((o) => o.id === s.id) === i);
  const areas = new Map<number, AreaStatus>();

  const coveredIn = (areaId: number) => {
    const coverage = coverageByArea?.get(areaId);
    return coverage ? new Set(coverage.covered.map((c) => c.id)) : null;
  };

  if (campsites.length) {
    const campsiteCampgrounds = campsites.map((s) => s.campgroundId);
    const allKnown = campsiteCampgrounds.every((id) => id !== null);
    for (const areaId of recAreaIds) {
      const covered = coveredIn(areaId);
      const inArea = campsites.filter((s) => s.campgroundId !== null && covered?.has(s.campgroundId));
      if (inArea.length) areas.set(areaId, { kind: "narrowed", to: "campsite", ids: inArea.map((s) => s.id) });
      else areas.set(areaId, covered && allKnown ? { kind: "skipped" } : { kind: "unknown" });
    }
    const skippedCampgroundIds = allKnown ? campgroundIds.filter((id) => !campsiteCampgrounds.includes(id)) : [];
    return { level: "campsite", count: campsites.length, areas, skippedCampgroundIds };
  }

  if (campgroundIds.length) {
    for (const areaId of recAreaIds) {
      const covered = coveredIn(areaId);
      const inArea = covered ? campgroundIds.filter((id) => covered.has(id)) : [];
      if (!covered) areas.set(areaId, { kind: "unknown" });
      else if (inArea.length) areas.set(areaId, { kind: "narrowed", to: "campground", ids: inArea });
      else areas.set(areaId, { kind: "skipped" });
    }
    return { level: "campground", count: campgroundIds.length, areas, skippedCampgroundIds: [] };
  }

  if (recAreaIds.length) {
    const polled = new Set<number>();
    let complete = true;
    for (const areaId of recAreaIds) {
      const coverage = coverageByArea?.get(areaId);
      if (!coverage) {
        areas.set(areaId, { kind: "unknown" });
        complete = false;
        continue;
      }
      areas.set(areaId, { kind: "full", coverage });
      coverage.covered.forEach((c) => polled.add(c.id));
    }
    return { level: "campground", count: complete ? polled.size : null, areas, skippedCampgroundIds: [] };
  }

  return { level: null, count: null, areas, skippedCampgroundIds: [] };
}

/** Picnic areas RIDB lists as campgrounds (e.g. Pinecrest Day Use Area). */
export function isDayUse(name: string): boolean {
  return /\bday use\b/i.test(name);
}

export function pluralize(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}
