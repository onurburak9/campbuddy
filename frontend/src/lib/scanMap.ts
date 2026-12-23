import type { AreaCoverage, CampgroundResult } from "../api/search";
import { pluralize, type CoverageSelection } from "./coverage";
import type { ScanResult } from "../types";

/**
 * What the campground map shows and offers, worked out from a scan's picks.
 * Follows the same rule as effectiveCoverage: only the most specific level
 * picked is scanned (campsites, else campgrounds, else whole areas).
 */

export type PinKind = "watched" | "available" | "unmonitored";

export interface MapCampground {
  id: number;
  name: string;
  /** Null when Recreation.gov has no location for it. */
  latitude: number | null;
  longitude: number | null;
  kind: PinKind;
  /** In one of the selected recreation areas, rather than only picked by itself. */
  inArea?: boolean;
  /** Recreation area name, for the Google Maps search. */
  area?: string;
  /** Why it can't be watched; only when unmonitored. */
  reason?: "not_reservable" | "disabled";
}

/** The button in the strip: its label, and the scan's campground picks after pressing it. */
export type MapAction = { label: string; campgroundIds: number[] } | null;

type ByArea = Map<number, AreaCoverage> | undefined;

const known = (ids: (number | null)[]) => [...new Set(ids.filter((id): id is number => id !== null))];

function selectedCoverage(sel: CoverageSelection, byArea: ByArea): AreaCoverage[] {
  return sel.recAreaIds.flatMap((id) => byArea?.get(id) ?? []);
}

/** Campgrounds picked directly, or through one of their campsites. Empty: whole areas are watched. */
function pickedIds(sel: CoverageSelection): number[] {
  return known(sel.campsites.length ? sel.campsites.map((s) => s.campgroundId) : sel.campgroundIds);
}

export function watchedCampgroundIds(sel: CoverageSelection, byArea: ByArea): Set<number> {
  if (sel.campsites.length || sel.campgroundIds.length) return new Set(pickedIds(sel));
  return new Set(selectedCoverage(sel, byArea).flatMap((a) => a.covered.map((c) => c.id)));
}

/** Picks that no selected area includes, so their name and location need looking up. */
export function missingCampgroundIds(sel: CoverageSelection, byArea: ByArea): number[] {
  if (sel.recAreaIds.length && !byArea) return [];
  const inAreas = new Set(selectedCoverage(sel, byArea).flatMap((a) => [...a.covered, ...a.not_monitored].map((c) => c.id)));
  return pickedIds(sel).filter((id) => !inAreas.has(id));
}

export function mapCampgrounds(
  sel: CoverageSelection,
  byArea: ByArea,
  resolved: CampgroundResult[],
  areaNames?: Map<number, string>,
): MapCampground[] {
  const watched = watchedCampgroundIds(sel, byArea);
  const kind = (id: number): PinKind => (watched.has(id) ? "watched" : "available");
  const byId = new Map<number, MapCampground>();
  const add = (c: MapCampground) => { if (!byId.has(c.id)) byId.set(c.id, c); };

  for (const coverage of selectedCoverage(sel, byArea)) {
    const area = areaNames?.get(coverage.rec_area_id);
    for (const c of coverage.covered)
      add({ id: c.id, name: c.name, latitude: c.latitude ?? null, longitude: c.longitude ?? null, kind: kind(c.id), inArea: true, area });
    for (const c of coverage.not_monitored)
      add({
        id: c.id, name: c.name, latitude: c.latitude ?? null, longitude: c.longitude ?? null,
        kind: "unmonitored", inArea: true, area, reason: c.reason,
      });
  }
  const missing = new Set(missingCampgroundIds(sel, byArea));
  for (const c of resolved)
    if (missing.has(c.id))
      add({
        id: c.id, name: c.name, latitude: c.latitude ?? null, longitude: c.longitude ?? null,
        kind: kind(c.id), area: c.recreation_area,
      });
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function isLocated(c: MapCampground): c is MapCampground & { latitude: number; longitude: number } {
  return c.latitude !== null && c.longitude !== null;
}

/** The exact spot when we know it, else a search for the name and its area. */
export function googleMapsUrl(c: MapCampground): string {
  const query = isLocated(c) ? `${c.latitude},${c.longitude}` : [c.name, c.area].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

const CAMPSITES_ONLY = "You picked campsites, so only those are scanned.";

/**
 * The line under the wizard's map. A tap only selects a pin; this says what it
 * is and what the button would do, because the first pick replaces the whole
 * area (16 campgrounds become 1).
 */
export function pinStrip(
  tapped: MapCampground | null,
  sel: CoverageSelection,
  all: MapCampground[],
): { title: string; text: string; action: MapAction } {
  const picks = sel.campgroundIds;
  const inArea = all.filter((c) => c.inArea && c.kind !== "unmonitored");
  const total = inArea.length;

  if (sel.campsites.length)
    return { title: tapped?.name ?? `Watching ${pluralize(sel.campsites.length, "campsite")}`, text: CAMPSITES_ONLY, action: null };

  if (!tapped) {
    if (!picks.length && !total)
      return { title: "Nothing here to watch", text: "None of these campgrounds can be booked online.", action: null };
    if (!picks.length)
      return total === 1
        ? { title: "Watching the only campground here", text: "", action: null }
        : { title: `Watching all ${total} campgrounds`, text: "Tap a pin if you only want some of them.", action: null };
    // "2 of 16" only makes sense when every pick is one of the 16.
    if (!total || !picks.every((id) => inArea.some((c) => c.id === id)))
      return { title: `Watching ${pluralize(picks.length, "campground")}`, text: "", action: null };
    return {
      title: `Watching ${picks.length} of ${total}`,
      text: picks.length < total ? "Tap another pin to add it." : "",
      action: { label: `Watch all ${total}`, campgroundIds: [] },
    };
  }

  const title = tapped.name;
  const picked = picks.includes(tapped.id);
  const without = picks.filter((id) => id !== tapped.id);
  if (tapped.kind === "unmonitored")
    return {
      title,
      text: `${tapped.reason === "disabled" ? "Not open for booking right now." : "First come, first served."} We can't watch it.`,
      action: picked ? { label: "Remove it", campgroundIds: without } : null,
    };
  if (picked)
    return {
      title,
      text: without.length ? "Watched." : "The only campground this scan watches.",
      action: {
        label: !without.length && total ? (total === 1 ? "Watch the whole area" : `Watch all ${total} instead`) : "Stop watching",
        campgroundIds: without,
      },
    };
  if (picks.length) return { title, text: "Not watched.", action: { label: "Watch this one too", campgroundIds: [...picks, tapped.id] } };
  if (total === 1) return { title, text: "Watched.", action: null };
  return {
    title,
    text: `Watched, along with ${total - 1} ${total - 1 === 1 ? "other" : "others"}.`,
    action: { label: "Watch only this one", campgroundIds: [tapped.id] },
  };
}

/** Open campsites per campground, from a scan's results. A site open on several dates counts once. */
export function openCountsByCampground(results: ScanResult[]): Map<number, number> {
  const sites = new Map<number, Set<string>>();
  for (const r of results) {
    const id = Number(r.facility_id);
    if (!r.is_available || !r.facility_id || !Number.isInteger(id)) continue;
    if (!sites.has(id)) sites.set(id, new Set());
    sites.get(id)!.add(r.campsite_id);
  }
  return new Map([...sites].map(([id, set]) => [id, set.size]));
}
