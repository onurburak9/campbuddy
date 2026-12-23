import { useState } from "react";
import type { AreaCoverage } from "../../api/search";
import { useMapCampgrounds } from "../../hooks/useMapCampgrounds";
import type { CoverageSelection } from "../../lib/coverage";
import type { PinTone } from "../../lib/groupPins";
import { googleMapsUrl, isLocated, pinStrip } from "../../lib/scanMap";
import { CampgroundMap } from "../map/CampgroundMap";
import { MapKey, MapStrip } from "../map/MapStrip";
import { Button } from "../ui/Button";

const KEY: { tone: PinTone; label: string }[] = [
  { tone: "watched", label: "Watched" },
  { tone: "available", label: "Not watched" },
  { tone: "unmonitored", label: "Can't be booked online" },
];

/**
 * The selected areas' campgrounds on a map, for picking. Tapping a pin only
 * describes it; the button changes the scan, because the first pick replaces
 * the whole area.
 */
export function WizardMap({ selection, byArea, onPick }: {
  selection: CoverageSelection;
  byArea: Map<number, AreaCoverage> | undefined;
  onPick: (campgrounds: { id: number; name: string }[]) => void;
}) {
  const campgrounds = useMapCampgrounds(selection, byArea);
  const [tappedId, setTappedId] = useState<number | null>(null);
  const located = campgrounds.filter(isLocated);
  if (!located.length) return null;

  const tapped = campgrounds.find((c) => c.id === tappedId) ?? null;
  const { title, text, action } = pinStrip(tapped, selection, campgrounds);
  const nameOf = (id: number) => campgrounds.find((c) => c.id === id)?.name ?? `ID ${id}`;
  const key: { tone: PinTone; text?: string; label: string }[] = KEY.filter((k) => located.some((c) => c.kind === k.tone));
  if (located.length > 1) key.push({ tone: "watched", text: "2", label: "Close together, tap to zoom in" });

  return (
    <div className="space-y-2" data-testid="wizard-map">
      <CampgroundMap campgrounds={campgrounds} selectedId={tapped?.id ?? null} onSelect={setTappedId} className="h-[340px]" />
      <MapStrip title={title} text={text} mapsUrl={tapped ? googleMapsUrl(tapped) : undefined}>
        {action && (
          <Button type="button" variant="chip" size="sm" onClick={() => onPick(action.campgroundIds.map((id) => ({ id, name: nameOf(id) })))}>
            {action.label}
          </Button>
        )}
      </MapStrip>
      <MapKey items={key} />
    </div>
  );
}
