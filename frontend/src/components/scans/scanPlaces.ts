import { search } from "../../api/search";
import { useResolvedNames } from "../../hooks/useResolvedNames";
import type { Scan } from "../../types";

function place(ids: number[] | null, names: Map<number, string>, many: string): string | null {
  if (!ids?.length) return null;
  if (ids.length > 1) return `${ids.length} ${many}`;
  // One place: its name once it resolves. Never a raw id.
  return names.get(ids[0]) ?? null;
}

/**
 * The places a scan watches, most specific first: "Acorn Campground · New
 * Hogan Lake", or "3 campgrounds · Yosemite National Park". Empty while names
 * are loading.
 */
export function useScanPlaces(scan: Scan): string[] {
  const areas = useResolvedNames(scan.rec_area_ids ?? [], search.resolveRecreationAreas);
  const campgrounds = useResolvedNames(scan.campground_ids ?? [], search.resolveCampgrounds);
  const sites = scan.campsite_ids?.length
    ? `${scan.campsite_ids.length} site${scan.campsite_ids.length === 1 ? "" : "s"}`
    : null;
  return [
    sites,
    place(scan.campground_ids, campgrounds, "campgrounds"),
    place(scan.rec_area_ids, areas, "recreation areas"),
  ].filter((p): p is string => !!p);
}
