import { Component, lazy, Suspense, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import { isLocated, type MapCampground } from "../../lib/scanMap";
import { NameButtons } from "./NameButtons";

// MapLibre is large, so it loads only when a map is actually shown.
const MapCanvas = lazy(() => import("./MapCanvas"));

export interface CampgroundMapProps {
  campgrounds: MapCampground[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  /** Open sites per campground. Given on the scan page, where pins count sites. */
  openCounts?: Map<number, number>;
  /** Sets the map's height. */
  className?: string;
}

/** A blocked download or a browser without WebGL must not take the page down with it. */
class MapBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <p role="status" className="rounded-[14px] bg-muted-bg px-4 py-3 text-sm text-soft">
        The map couldn't load. Everything else here still works.
      </p>
    );
  }
}

/** Campgrounds as pins. Shows nothing when none of them has a location. */
export function CampgroundMap({ className = "h-[340px]", ...props }: CampgroundMapProps) {
  const unlocated = props.campgrounds.filter((c) => !isLocated(c));
  if (unlocated.length === props.campgrounds.length) return null;
  return (
    <div className="space-y-2">
      <MapBoundary>
        <Suspense fallback={<div aria-hidden="true" className={cn("rounded-[14px] bg-muted-bg", className)} />}>
          <MapCanvas {...props} className={className} />
        </Suspense>
      </MapBoundary>
      {unlocated.length > 0 && (
        <NameButtons intro="No location from Recreation.gov:" campgrounds={unlocated} selectedId={props.selectedId} onSelect={props.onSelect} />
      )}
    </div>
  );
}
