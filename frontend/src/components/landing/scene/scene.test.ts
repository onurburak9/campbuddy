import { describe, expect, it } from "vitest";
import { DAY, NIGHT, mix, smoothstep, stepMode, MODE_TRANSITION_S } from "./params";
import { ARC_NARROW, ARC_WIDE, arcPoint, arcVisibility } from "./sky";
import { NARROW_PX, sceneLayout } from "./layout";
import {
  CARVE_DEPTH, ISLAND_RADIUS, baseHeight, distToStream, hash3, heightAt, mulberry32,
  radialFraction, radiusAt, streamCurve,
} from "./geometry";

describe("day/night parameters", () => {
  it("night is darker and the camp glows", () => {
    expect(NIGHT.hemiIntensity).toBeLessThan(DAY.hemiIntensity);
    expect(NIGHT.sunIntensity).toBeLessThan(DAY.sunIntensity);
    expect(NIGHT.fireIntensity).toBeGreaterThan(DAY.fireIntensity);
    expect(DAY.tentLight).toBe(0);
    expect(NIGHT.tentLight).toBeGreaterThan(0);
  });

  it("stars and clouds trade places", () => {
    expect([DAY.starOpacity, DAY.cloudOpacity]).toEqual([0, 1]);
    expect([NIGHT.starOpacity, NIGHT.cloudOpacity]).toEqual([1, 0]);
  });

  it("mix interpolates linearly", () => {
    expect(mix(0, 10, 0)).toBe(0);
    expect(mix(0, 10, 0.5)).toBe(5);
    expect(mix(0, 10, 1)).toBe(10);
  });

  it("smoothstep eases in and out and clamps", () => {
    expect(smoothstep(0)).toBe(0);
    expect(smoothstep(1)).toBe(1);
    expect(smoothstep(0.5)).toBeCloseTo(0.5);
    expect(smoothstep(0.1)).toBeLessThan(0.1);
    expect(smoothstep(-1)).toBe(0);
    expect(smoothstep(2)).toBe(1);
  });

  it("a switch takes the transition time and never overshoots", () => {
    let k = 0;
    let frames = 0;
    while (k < 1 && frames < 1000) { k = stepMode(k, 1, 1 / 60); frames++; }
    expect(k).toBe(1);
    expect(frames / 60).toBeCloseTo(MODE_TRANSITION_S, 1);
    expect(stepMode(0.99, 1, 1)).toBe(1);
  });

  it("switching back mid-way reverses from where it is", () => {
    expect(stepMode(0.5, 0, 0.16)).toBeCloseTo(0.4);
  });
});

describe("sun and moon arc", () => {
  const ARCS = [ARC_WIDE, ARC_NARROW];

  it("the body that is up is fully visible", () => {
    for (const arc of ARCS) {
      expect(arcVisibility(arc.sun.day)).toBe(1);
      expect(arcVisibility(arc.moon.night)).toBe(1);
    }
  });

  it("the body that has set is hidden", () => {
    for (const arc of ARCS) {
      expect(arcVisibility(arc.sun.night)).toBe(0);
      expect(arcVisibility(arc.moon.day)).toBe(0);
    }
  });

  it("a setting body fades on the way down", () => {
    const { sun } = ARC_WIDE;
    const mid = sun.day + (sun.night - sun.day) * 0.35;
    const v = arcVisibility(mid);
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(1);
  });

  it("the risen body sits higher than the set one", () => {
    for (const arc of ARCS) {
      expect(arcPoint(arc, arc.sun.day)[1]).toBeGreaterThan(arcPoint(arc, arc.sun.night)[1]);
      expect(arcPoint(arc, arc.moon.night)[1]).toBeGreaterThan(arcPoint(arc, arc.moon.day)[1]);
    }
  });

  it("both live behind the island, away from the camera", () => {
    expect(arcPoint(ARC_WIDE, 1)[2]).toBeLessThan(0);
    expect(arcPoint(ARC_NARROW, 1)[2]).toBeLessThan(0);
  });
});

describe("layout", () => {
  it("desktop pushes the island right of the text", () => {
    const l = sceneLayout(1200, 800);
    expect(l.narrow).toBe(false);
    expect(l.offsetX).toBeCloseTo(-1200 * 0.19);
    expect(l.offsetY).toBe(0);
    expect(l.arc).toBe(ARC_WIDE);
  });

  it("phones push the island below the text, farther away and cheaper to render", () => {
    const l = sceneLayout(390, 844);
    expect(l.narrow).toBe(true);
    expect(l.offsetX).toBe(0);
    expect(l.offsetY).toBeLessThan(0);
    expect(l.distance).toBeGreaterThan(sceneLayout(1200, 800).distance);
    expect(l.pixelRatioCap).toBeLessThan(2);
    expect(l.shadowMapSize).toBeLessThan(2048);
    expect(l.arc).toBe(ARC_NARROW);
    expect(l.cloudOffset[1]).toBeLessThan(0); // clouds drop below the buttons
  });

  it("the breakpoint is exclusive", () => {
    expect(sceneLayout(NARROW_PX - 1, 800).narrow).toBe(true);
    expect(sceneLayout(NARROW_PX, 800).narrow).toBe(false);
  });
});

describe("island geometry", () => {
  it("the outline stays irregular but bounded", () => {
    const radii = Array.from({ length: 360 }, (_, i) => radiusAt((i / 360) * Math.PI * 2));
    expect(Math.min(...radii)).toBeGreaterThan(ISLAND_RADIUS * 0.7);
    expect(Math.max(...radii)).toBeLessThan(ISLAND_RADIUS * 1.3);
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(0.5);
  });

  it("the grass domes up in the middle and meets the rim at zero", () => {
    expect(baseHeight(0, 0)).toBeCloseTo(0.2);
    const a = 1.3;
    expect(baseHeight(Math.cos(a) * radiusAt(a), Math.sin(a) * radiusAt(a))).toBeCloseTo(0);
    expect(radialFraction(Math.cos(a) * radiusAt(a), Math.sin(a) * radiusAt(a))).toBeCloseTo(1);
  });

  it("the stream carves a channel exactly along its course", () => {
    const p = streamCurve.getPointAt(0.5);
    expect(distToStream(p.x, p.z)).toBeLessThan(0.05);
    expect(baseHeight(p.x, p.z) - heightAt(p.x, p.z)).toBeCloseTo(CARVE_DEPTH, 1);
    expect(heightAt(3, -3)).toBeCloseTo(baseHeight(3, -3));
  });

  it("the PRNG is deterministic per seed", () => {
    const a = mulberry32(11), b = mulberry32(11);
    const xs = Array.from({ length: 5 }, a), ys = Array.from({ length: 5 }, b);
    expect(xs).toEqual(ys);
    xs.forEach((x) => { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); });
  });

  it("hash3 gives the same value for the same position", () => {
    expect(hash3(1, 2, 3)).toBe(hash3(1, 2, 3));
    expect(hash3(1, 2, 3)).not.toBe(hash3(3, 2, 1));
  });
});
