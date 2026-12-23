/** URLs for the scan dashboard: which scan is open, which tab, and the wizard. */

/**
 * The dashboard with no scan open. "/" is the public landing page for everyone,
 * signed in or not. Scan URLs stay at /scans/... because alert emails and
 * Telegram messages link to them.
 */
export const DASHBOARD_PATH = "/dashboard";

export const SCAN_TABS = ["overview", "results", "runs", "settings"] as const;
export type ScanTab = (typeof SCAN_TABS)[number];

export const NEW_SCAN_PATH = "/scans/new";
/** Matches `/scans/:scanId` and `/scans/:scanId/:tab`. Also matches `/scans/new` — check that first. */
export const SCAN_PATH_PATTERN = "/scans/:scanId/:tab?";

/** `/scans/:id` for the Overview tab, `/scans/:id/<tab>` for the others. */
export function scanPath(id: number, tab: ScanTab = "overview"): string {
  return tab === "overview" ? `/scans/${id}` : `/scans/${id}/${tab}`;
}

/** A positive integer scan id from a URL segment, or null if it isn't one. */
export function parseScanId(segment: string | undefined): number | null {
  if (!segment || !/^\d+$/.test(segment)) return null;
  const id = Number(segment);
  return id > 0 && Number.isSafeInteger(id) ? id : null;
}

/** The tab named by a URL segment; anything unknown falls back to Overview. */
export function parseScanTab(segment: string | undefined): ScanTab {
  return (SCAN_TABS as readonly string[]).includes(segment ?? "") ? (segment as ScanTab) : "overview";
}

/** The Results tab showing one campground, as the map's "See open sites" opens it. */
export function campgroundResultsPath(scanId: number, campgroundId: number): string {
  return `${scanPath(scanId, "results")}?campground=${campgroundId}`;
}
