// Day and night looks for the campsite scene. Values come from the approved
// prototype (docs/superpowers/specs/assets/2026-12-01-landing-hero-prototype.html)
// and are documented in the design doc's "Lighting by mode" table.

export interface ModeParams {
  background: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPosition: [number, number, number];
  fireIntensity: number;
  tentLight: number;
  tentEmissive: number;
  doorEmissive: number;
  starOpacity: number;
  cloudOpacity: number;
  waterEmissive: number;
  waterOpacity: number;
  exposure: number;
  sparkGlow: number;
}

export const DAY: ModeParams = {
  background: "#BFE0F7",
  hemiSky: "#DDEFFF",
  hemiGround: "#6B8F5E",
  hemiIntensity: 1.15,
  sunColor: "#FFF1D8",
  sunIntensity: 2.4,
  sunPosition: [9, 14, 7],
  fireIntensity: 0.7,
  tentLight: 0,
  tentEmissive: 0,
  doorEmissive: 0,
  starOpacity: 0,
  cloudOpacity: 1,
  waterEmissive: 0,
  waterOpacity: 0.8,
  exposure: 1.0,
  sparkGlow: 0.7,
};

export const NIGHT: ModeParams = {
  background: "#0C1230",
  hemiSky: "#2B3B6E",
  hemiGround: "#0B1024",
  hemiIntensity: 0.32,
  sunColor: "#9FB3FF",
  sunIntensity: 0.5,
  sunPosition: [-9, 14, -7],
  fireIntensity: 3.4,
  tentLight: 1.7,
  tentEmissive: 0.42,
  doorEmissive: 1.1,
  starOpacity: 1,
  cloudOpacity: 0,
  waterEmissive: 0.55,
  waterOpacity: 0.88,
  exposure: 1.12,
  sparkGlow: 1,
};

/** Seconds a day/night switch takes in the scene. */
export const MODE_TRANSITION_S = 1.6;

export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export const smoothstep = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** Advance a 0 (day) .. 1 (night) progress toward `target` by one frame. */
export function stepMode(current: number, target: number, dt: number, duration = MODE_TRANSITION_S): number {
  const gap = target - current;
  if (Math.abs(gap) < 1e-6) return target;
  const step = Math.min(Math.abs(gap), dt / duration);
  return current + Math.sign(gap) * step;
}
