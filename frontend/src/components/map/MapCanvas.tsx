import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Map as MapLibreMap, Marker, NavigationControl, type LngLatBoundsLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./map.css";
import { useCurrentMode } from "../../contexts/ModeContext";
import { cn } from "../../lib/cn";
import { groupPins, pinFace } from "../../lib/groupPins";
import { isLocated } from "../../lib/scanMap";
import { basemapStyle } from "./basemapStyle";
import type { CampgroundMapProps } from "./CampgroundMap";
import { NameButtons } from "./NameButtons";
import { Pin } from "./Pin";

const MAX_ZOOM = 14;
// More room on the right, where the zoom buttons sit, so they never cover a pin.
const FIT_PADDING = { top: 44, bottom: 44, left: 44, right: 76 };

interface Located { id: number; latitude: number; longitude: number }

function boundsOf(points: Located[]): LngLatBoundsLike {
  const lat = points.map((p) => p.latitude);
  const lng = points.map((p) => p.longitude);
  return [[Math.min(...lng), Math.min(...lat)], [Math.max(...lng), Math.max(...lat)]];
}

function styleFor(container: HTMLElement) {
  const tokens = getComputedStyle(container);
  return basemapStyle((name) => tokens.getPropertyValue(name).trim());
}

/** Puts React children on the map at a point. */
function OnMap({ map, at, children }: { map: MapLibreMap; at: [number, number]; children: ReactNode }) {
  const [element] = useState(() => {
    const el = document.createElement("div");
    // MapLibre makes an unlabeled marker a button of its own; the pin inside already is one.
    el.setAttribute("role", "presentation");
    el.setAttribute("aria-label", "");
    return el;
  });
  const [lng, lat] = at;
  useEffect(() => {
    const marker = new Marker({ element }).setLngLat([lng, lat]).addTo(map);
    return () => { marker.remove(); };
  }, [map, element, lng, lat]);
  return createPortal(children, element);
}

/** The map itself. Only reached through CampgroundMap, which loads this file (and MapLibre) on demand. */
export default function MapCanvas({ campgrounds, selectedId, onSelect, openCounts, className }: CampgroundMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  // Bumped whenever pins may have moved apart or together on screen.
  const [view, setView] = useState(0);
  const [here, setHere] = useState<number[]>([]);
  const mode = useCurrentMode();

  const located = useMemo(() => campgrounds.filter(isLocated), [campgrounds]);
  const where = located.map((c) => `${c.id}:${c.latitude}:${c.longitude}`).sort().join();
  const fitted = useRef(where);
  const styled = useRef(mode);

  useEffect(() => {
    let created: MapLibreMap;
    try {
      created = new MapLibreMap({
        container: container.current!,
        style: styleFor(container.current!),
        bounds: boundsOf(located),
        fitBoundsOptions: { padding: FIT_PADDING, maxZoom: 12 },
        maxZoom: MAX_ZOOM,
        // One finger scrolls the page, two move the map.
        cooperativeGestures: true,
        // Flat and north-up: with no compass there'd be no way back from a two-finger twist,
        // and tilting would leave the pin groups measured for the old view.
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        maxPitch: 0,
        attributionControl: { compact: false },
      });
    } catch (e) {
      setFailure(e ?? new Error("map failed to start"));
      return;
    }
    created.touchZoomRotate.disableRotation();
    created.addControl(new NavigationControl({ showCompass: false }), "top-right");
    const regroup = () => { setView((v) => v + 1); };
    created.on("zoomend", regroup);
    created.on("resize", regroup);
    setMap(created);
    return () => created.remove();
    // The map is built once; the effects below keep it up to date.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!map || fitted.current === where) return;
    fitted.current = where;
    setHere([]);
    map.fitBounds(boundsOf(located), { padding: FIT_PADDING, maxZoom: 12 });
  }, [map, where, located]);

  useEffect(() => {
    if (!map || styled.current === mode) return;
    styled.current = mode;
    map.setStyle(styleFor(container.current!));
  }, [map, mode]);

  const groups = useMemo(
    () => (map ? groupPins(located, (c) => map.project([c.longitude, c.latitude])) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [map, located, view],
  );

  // Handled by the error boundary in CampgroundMap.
  if (failure) throw failure;

  function open(group: typeof located) {
    if (group.length === 1) {
      setHere([]);
      onSelect(group[0].id);
    } else if (map!.getZoom() >= MAX_ZOOM - 0.01) setHere(group.map((c) => c.id));
    else map!.fitBounds(boundsOf(group), { padding: { ...FIT_PADDING, top: 70, bottom: 70, left: 70 }, maxZoom: MAX_ZOOM });
  }

  const listed = located.filter((c) => here.includes(c.id));
  return (
    <div className="campground-map space-y-2">
      <div ref={container} className={cn("relative z-0 overflow-hidden rounded-[14px] border border-line-strong bg-muted-bg", className)} />
      {map && groups.map((group) => {
        const face = pinFace(group, openCounts);
        const mean = (of: (c: (typeof group)[number]) => number) => group.reduce((sum, c) => sum + of(c), 0) / group.length;
        return (
          <OnMap key={group.map((c) => c.id).join()} map={map} at={[mean((c) => c.longitude), mean((c) => c.latitude)]}>
            <Pin {...face} selected={group.some((c) => c.id === selectedId)} onClick={() => open(group)} />
          </OnMap>
        );
      })}
      {listed.length > 0 && <NameButtons intro="At this spot:" campgrounds={listed} selectedId={selectedId} onSelect={onSelect} />}
    </div>
  );
}
