import { useQuery } from "@tanstack/react-query";

interface Named {
  id: number;
  name: string;
}

/**
 * Resolves a plain list of numeric IDs (e.g. rec_area_ids/campground_ids/campsite_ids
 * on a Scan) to the full items the resolve function returns. Names from
 * recreation.gov are stable, so results are cached indefinitely.
 *
 * Returns undefined while loading or disabled.
 */
export function useResolvedItems<T extends Named>(
  ids: number[],
  resolve: (ids: number[]) => Promise<T[]>,
): T[] | undefined {
  const { data } = useQuery({
    queryKey: ["resolve-names", resolve.name, ids],
    queryFn: () => resolve(ids),
    enabled: ids.length > 0,
    staleTime: Infinity,
  });
  return data;
}

/**
 * Same lookup as useResolvedItems, reduced to a Map<id, name>.
 *
 * Returns an empty map while loading or if resolution yields nothing, so
 * callers can fall back to displaying the raw ID.
 */
export function useResolvedNames(
  ids: number[],
  resolve: (ids: number[]) => Promise<Named[]>,
): Map<number, string> {
  const data = useResolvedItems(ids, resolve);
  if (!data) return new Map();
  return new Map(data.map((item) => [item.id, item.name]));
}
