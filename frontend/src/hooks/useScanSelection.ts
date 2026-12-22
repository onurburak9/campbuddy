import { search } from "../api/search";
import type { CoverageSelection } from "../lib/coverage";
import type { Scan } from "../types";
import { useResolvedItems } from "./useResolvedNames";

/** A saved scan's picks, with each campsite's campground once it's looked up. */
export function useScanSelection(scan: Scan): CoverageSelection {
  const campsites = useResolvedItems(scan.campsite_ids ?? [], search.resolveCampsites);
  return {
    recAreaIds: scan.rec_area_ids ?? [],
    campgroundIds: scan.campground_ids ?? [],
    campsites: (scan.campsite_ids ?? []).map((id) => ({
      id,
      campgroundId: campsites?.find((c) => c.id === id)?.campground_id ?? null,
    })),
  };
}
