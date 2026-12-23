import { pluralize } from "./coverage";
import type { MapCampground, PinKind } from "./scanMap";

/** Two pins closer than this many pixels overlap. */
export const PIN_RADIUS = 26;

/** Joins pins that would overlap on screen. The same pins give the same groups in any order. */
export function groupPins<T extends { id: number }>(
  items: T[],
  xy: (item: T) => { x: number; y: number },
  radius = PIN_RADIUS,
): T[][] {
  let left = [...items].sort((a, b) => a.id - b.id).map((item) => ({ item, ...xy(item) }));
  const groups: T[][] = [];
  while (left.length) {
    const [first] = left;
    const near = (p: { x: number; y: number }) => Math.hypot(p.x - first.x, p.y - first.y) < radius;
    groups.push(left.filter(near).map((p) => p.item));
    left = left.filter((p) => !near(p));
  }
  return groups;
}

export type PinTone = PinKind | "open";

const ALONE: Record<PinKind, string> = {
  watched: "watched",
  available: "not watched",
  unmonitored: "can't be booked online",
};

/**
 * How one pin (or several joined ones) looks and reads. With openCounts (the
 * scan page) numbers are open sites; without (the wizard) they're campgrounds.
 */
export function pinFace(group: MapCampground[], openCounts?: Map<number, number>): { tone: PinTone; text: string; label: string } {
  const [first] = group;
  const joined = group.length > 1;
  const name = joined ? `${group.length} campgrounds` : first.name;
  const suffix = joined ? ". Zoom in" : "";

  if (openCounts) {
    const open = group.reduce((sum, c) => sum + (openCounts.get(c.id) ?? 0), 0);
    return open
      ? { tone: "open", text: String(open), label: `${name}, ${pluralize(open, "site")} open${suffix}` }
      : { tone: "watched", text: joined ? String(group.length) : "", label: `${name}, nothing open${suffix}` };
  }

  if (!joined) return { tone: first.kind, text: "", label: `${name}, ${ALONE[first.kind]}` };
  const bookable = group.filter((c) => c.kind !== "unmonitored").length;
  const watched = group.filter((c) => c.kind === "watched").length;
  if (!bookable) return { tone: "unmonitored", text: String(group.length), label: `${name}, none can be booked online${suffix}` };
  if (!watched) return { tone: "available", text: String(bookable), label: `${name}, none watched${suffix}` };
  return {
    tone: "watched",
    text: watched < bookable ? `${watched}/${bookable}` : String(bookable),
    label: `${name}, ${watched} watched${suffix}`,
  };
}
