import type { MapCampground } from "../../lib/scanMap";

/** "No location from Recreation.gov: A, B", where each name can be picked like a pin. */
export function NameButtons({ intro, campgrounds, selectedId, onSelect }: {
  intro: string; campgrounds: MapCampground[]; selectedId: number | null; onSelect: (id: number) => void;
}) {
  return (
    <p className="text-[13px] leading-relaxed text-soft">
      {intro}{" "}
      {campgrounds.map((c, i) => (
        <span key={c.id}>
          {i > 0 && ", "}
          <button
            type="button"
            aria-pressed={c.id === selectedId}
            onClick={() => onSelect(c.id)}
            className="text-left text-good underline aria-pressed:font-semibold"
          >
            {c.name}
          </button>
        </span>
      ))}
    </p>
  );
}
