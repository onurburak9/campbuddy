// The sun and moon ride one arc in a backdrop that turns with the camera, so
// whichever is up always sits in open sky; the other sets below the island
// and fades out. Constants were fitted against the rendered layout so the
// risen body lands clear of the headline and the island.

export interface Arc {
  cx: number;
  cy: number;
  cz: number;
  r: number;
  /** Angles (radians) along the arc for each body, by mode. */
  sun: { day: number; night: number };
  moon: { day: number; night: number };
}

/** Desktop (1200×800): risen sun at ~83% across / 19% down, risen moon at ~62% / 14%. */
export const ARC_WIDE: Arc = {
  cx: -1, cy: -18, cz: -28, r: 18,
  sun: { day: 1.1, night: -0.4 },
  moon: { day: 3.55, night: 1.7 },
};
/**
 * Phones (390×844): the text fills the top of the hero, so the bodies rise
 * into the gap above the island, right of centre (sun ~78% / 45%, moon
 * ~68% / 44%), and sit farther back so they read smaller.
 */
export const ARC_NARROW: Arc = {
  cx: 5, cy: -28, cz: -50, r: 18,
  sun: { day: 1.45, night: -0.4 },
  moon: { day: 3.55, night: 1.6 },
};

export function arcPoint(arc: Arc, theta: number): [number, number, number] {
  return [arc.cx + arc.r * Math.cos(theta), arc.cy + arc.r * Math.sin(theta), arc.cz];
}

/** 1 when the body is up, fading to 0 as it sets. */
export function arcVisibility(theta: number): number {
  return Math.min(1, Math.max(0, (Math.sin(theta) - 0.3) / 0.45));
}
