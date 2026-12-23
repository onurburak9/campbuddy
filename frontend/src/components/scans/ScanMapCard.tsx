import { useState } from "react";
import { Link } from "react-router-dom";
import { useMapCampgrounds } from "../../hooks/useMapCampgrounds";
import { useScanSelection } from "../../hooks/useScanSelection";
import { pluralize } from "../../lib/coverage";
import { googleMapsUrl, isLocated, openCountsByCampground } from "../../lib/scanMap";
import { campgroundResultsPath } from "../../lib/scanRoutes";
import type { Scan, ScanResult } from "../../types";
import { CampgroundMap } from "../map/CampgroundMap";
import { MapKey, MapStrip } from "../map/MapStrip";
import { buttonClasses } from "../ui/Button";
import { useAreaCoverage } from "./CoverageSummary";

/** Where a scan looks, with how many sites are open at each campground right now. */
export function ScanMapCard({ scan, results }: { scan: Scan; results: ScanResult[] }) {
  const selection = useScanSelection(scan);
  const { byArea } = useAreaCoverage(selection.recAreaIds);
  const watched = useMapCampgrounds(selection, byArea).filter((c) => c.kind === "watched");
  const openCounts = openCountsByCampground(results);
  const newestOpen = results
    .filter((r) => r.is_available)
    .sort((a, b) => b.first_seen_at.localeCompare(a.first_seen_at))
    .map((r) => Number(r.facility_id))
    .find((id) => watched.some((c) => c.id === id));
  const [tappedId, setTappedId] = useState<number | null>(null);
  if (!watched.some(isLocated)) return null;

  const selected = watched.find((c) => c.id === (tappedId ?? newestOpen)) ?? null;
  const open = selected ? openCounts.get(selected.id) ?? 0 : 0;
  // Only open sites at watched campgrounds have a pin to point at.
  const anyOpen = watched.some((c) => (openCounts.get(c.id) ?? 0) > 0);

  return (
    <section aria-labelledby="scan-map-title" className="rounded-[18px] border border-line bg-surface px-5 py-[18px]">
      <h3 id="scan-map-title" className="mb-3 text-[17px] font-bold text-ink">Where we're looking</h3>
      <div className="space-y-2">
        <CampgroundMap
          campgrounds={watched}
          selectedId={selected?.id ?? null}
          onSelect={setTappedId}
          openCounts={openCounts}
          className="h-[280px]"
        />
        <MapStrip
          title={selected?.name ?? `Watching ${pluralize(watched.length, "campground")}`}
          text={open ? `${pluralize(open, "site")} open now` : "Nothing open right now."}
          mapsUrl={selected ? googleMapsUrl(selected) : undefined}
        >
          {selected && open > 0 && (
            <Link to={campgroundResultsPath(scan.id, selected.id)} className={buttonClasses({ variant: "chip", size: "sm" })}>
              See open sites
            </Link>
          )}
        </MapStrip>
        <MapKey
          items={[
            ...(anyOpen ? [{ tone: "open" as const, text: "1", label: "Open now: the number is open sites" }] : []),
            { tone: "watched" as const, label: anyOpen ? "Watched, nothing open" : "Watched" },
            ...(watched.filter(isLocated).length > 1 ? [{ tone: "watched" as const, text: "2", label: "Close together, tap to zoom in" }] : []),
          ]}
        />
      </div>
    </section>
  );
}
