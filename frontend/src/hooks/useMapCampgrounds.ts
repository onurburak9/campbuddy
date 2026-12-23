import { useMemo } from "react";
import { search, type AreaCoverage } from "../api/search";
import type { CoverageSelection } from "../lib/coverage";
import { mapCampgrounds, missingCampgroundIds, type MapCampground } from "../lib/scanMap";
import { useResolvedItems, useResolvedNames } from "./useResolvedNames";

/** Every campground the map should show for these picks, looking up any that no selected area includes. */
export function useMapCampgrounds(sel: CoverageSelection, byArea: Map<number, AreaCoverage> | undefined): MapCampground[] {
  const resolved = useResolvedItems(missingCampgroundIds(sel, byArea), search.resolveCampgrounds);
  const areaNames = useResolvedNames(sel.recAreaIds, search.resolveRecreationAreas);
  // Callers build these fresh on every render, so compare by content.
  const key = JSON.stringify([sel, [...(byArea?.keys() ?? [])], resolved?.map((c) => c.id), [...areaNames]]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => mapCampgrounds(sel, byArea, resolved ?? [], areaNames), [key]);
}
