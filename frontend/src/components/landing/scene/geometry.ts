import { CatmullRomCurve3, Vector3 } from "three";

/** Deterministic PRNG so the island looks the same on every visit. */
export function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable pseudo-random 0..1 from a position; seam vertices share positions, so they jitter alike. */
export function hash3(x: number, y: number, z: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

export const ISLAND_RADIUS = 5;

/** Irregular island outline: radius at angle `a` (radians). */
export function radiusAt(a: number): number {
  return ISLAND_RADIUS * (1 + 0.1 * Math.sin(2 * a + 0.5) + 0.07 * Math.sin(3 * a + 2.1) + 0.04 * Math.sin(5 * a + 0.3));
}

const polar = (a: number, f: number) => new Vector3(Math.cos(a) * radiusAt(a) * f, 0, Math.sin(a) * radiusAt(a) * f);

/** The stream enters at the back-left rim and pours over the front-right rim. */
export const streamCurve = new CatmullRomCurve3([
  polar(3.55, 1.08),
  new Vector3(-2.1, 0, -0.1),
  new Vector3(-0.4, 0, 1.25),
  new Vector3(1.6, 0, 1.15),
  polar(0.5, 1.08),
]);
const streamSamples = streamCurve.getSpacedPoints(240);

export function distToStream(x: number, z: number): number {
  let m = Infinity;
  for (const p of streamSamples) {
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < m) m = d;
  }
  return Math.sqrt(m);
}

export const CARVE_WIDTH = 0.6;
export const CARVE_DEPTH = 0.24;

/** Fraction of the island radius at (x, z): 0 at the centre, 1 on the rim. */
export function radialFraction(x: number, z: number): number {
  return Math.hypot(x, z) / radiusAt(Math.atan2(z, x));
}

/** Gentle dome of the grass, before the stream channel is carved. */
export function baseHeight(x: number, z: number): number {
  const rr = radialFraction(x, z);
  return 0.2 * (1 - rr * rr);
}

/** Grass height including the stream channel. */
export function heightAt(x: number, z: number): number {
  const d = distToStream(x, z);
  const carve = d < CARVE_WIDTH ? CARVE_DEPTH * (1 - (d / CARVE_WIDTH) ** 2) : 0;
  return baseHeight(x, z) - carve;
}

/** Water sits partway down the channel. */
export function waterLevel(x: number, z: number): number {
  return baseHeight(x, z) - CARVE_DEPTH * 0.62;
}
