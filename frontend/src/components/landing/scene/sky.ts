// The sun and moon ride one arc in a backdrop that turns with the camera, so
// whichever is up always sits in open sky; the other sets below the island
// and fades out. Constants were fitted against the rendered layout so the
// risen body lands clear of the headline and the island.

export interface Arc {
  cx: number;
  cy: number;
  cz: number;
  r: number;
}

/** Desktop: risen sun at ~83% across / 19% down, risen moon at ~62% / 14%. */
export const ARC_WIDE: Arc = { cx: -1, cy: -18, cz: -28, r: 18 };
/** Phones: the text takes the top of the hero, so the arc sits lower and nearer the island. */
export const ARC_NARROW: Arc = { cx: 0, cy: -20, cz: -28, r: 16 };

/** Angles (radians) along the arc for each body, by mode. */
export const SUN_THETA = { day: 1.1, night: -0.4 };
export const MOON_THETA = { day: 3.55, night: 1.7 };

export function arcPoint(arc: Arc, theta: number): [number, number, number] {
  return [arc.cx + arc.r * Math.cos(theta), arc.cy + arc.r * Math.sin(theta), arc.cz];
}

/** 1 when the body is up, fading to 0 as it sets. */
export function arcVisibility(theta: number): number {
  return Math.min(1, Math.max(0, (Math.sin(theta) - 0.3) / 0.45));
}
