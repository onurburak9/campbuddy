import * as THREE from "three";
import { DAY } from "./params";
import { baseHeight, hash3, heightAt, radialFraction, radiusAt, streamCurve, waterLevel } from "./geometry";

/**
 * Low-poly pieces of the campsite, shared by the live landing scene
 * (createScene.ts) and the rendered illustrations (scripts/render-illustrations).
 *
 * Every builder draws from `ctx.rnd` in a fixed order, so a given seed always
 * produces the same shapes. createScene calls them in the order it always has;
 * don't reorder rnd() calls inside a builder or the landing island changes.
 */
export interface BuildContext {
  rnd: () => number;
  /** Register a geometry or material for disposal. */
  track: <T extends { dispose(): void }>(d: T) => T;
  flat: (color: THREE.ColorRepresentation, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
  /** Shared bark color for trunks and logs. */
  trunkMat: THREE.MeshStandardMaterial;
}

export function createBuildContext(
  rnd: () => number,
  track: BuildContext["track"] = (d) => d,
): BuildContext {
  const flat: BuildContext["flat"] = (color, extra = {}) =>
    track(new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, ...extra }));
  let trunkMat: THREE.MeshStandardMaterial | null = null;
  return {
    rnd,
    track,
    flat,
    get trunkMat() {
      trunkMat ??= flat("#5B3A24");
      return trunkMat;
    },
  };
}

const C = (hex: string) => new THREE.Color(hex);

export function faceColors(geo: THREE.BufferGeometry, pick: (c: THREE.Color, x: number, y: number, z: number) => void) {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    pick(c, x, y, z);
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (i + k) * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

/** Faceted grass top of the island, with the stream channel carved in. */
export function buildIslandTop(ctx: BuildContext): THREE.Mesh {
  const { rnd, track } = ctx;
  let geo: THREE.BufferGeometry = new THREE.PlaneGeometry(2, 2, 46, 46);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i), v = pos.getY(i);
    const dx = u * Math.sqrt(1 - (v * v) / 2), dz = v * Math.sqrt(1 - (u * u) / 2);
    const a = Math.atan2(-dz, dx), rr = Math.hypot(dx, dz);
    const X = Math.cos(a) * rr * radiusAt(a), Z = Math.sin(a) * rr * radiusAt(a);
    const edge = Math.max(Math.abs(u), Math.abs(v)) > 0.999;
    pos.setXYZ(i, X, heightAt(X, Z) + (edge ? 0 : (rnd() - 0.5) * 0.09), Z);
  }
  geo = track(geo.toNonIndexed());
  geo.computeVertexNormals();
  const greens = ["#5FA463", "#68AD69", "#55985A", "#73B370"].map(C);
  const bank = C("#7A5636"), bankDark = C("#5F4128");
  faceColors(geo, (c, x, y, z) => {
    if (y < baseHeight(x, z) - 0.07) c.copy(rnd() < 0.5 ? bank : bankDark);
    else c.copy(greens[Math.floor(rnd() * greens.length)]).offsetHSL(0, 0, (rnd() - 0.5) * 0.04);
  });
  const top = new THREE.Mesh(geo, track(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 })));
  top.receiveShadow = true;
  return top;
}

/** The grass edge around the island. */
export function buildIslandLip(ctx: BuildContext): THREE.Mesh {
  let geo: THREE.BufferGeometry = new THREE.CylinderGeometry(1, 1, 0.42, 80, 1, true);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x);
    const r = radiusAt(a) * (y > 0 ? 1 : 0.975);
    pos.setXYZ(i, Math.cos(a) * r, y - 0.21, Math.sin(a) * r);
  }
  geo = ctx.track(geo.toNonIndexed());
  geo.computeVertexNormals();
  const lip = new THREE.Mesh(geo, ctx.flat("#4C8F53"));
  lip.receiveShadow = true;
  return lip;
}

/** Soil fading to rock under the island. */
export function buildIslandUnderside(ctx: BuildContext): THREE.Mesh {
  const { rnd, track } = ctx;
  let geo: THREE.BufferGeometry = new THREE.ConeGeometry(1, 3.3, 22, 6, true);
  geo.rotateX(Math.PI);
  geo.translate(0, -0.42 - 1.65, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const a = Math.atan2(z, x), rr = Math.hypot(x, z);
    const j = hash3(Math.round(x * 1000), Math.round(y * 1000), Math.round(z * 1000));
    const ring = Math.abs(y + 0.42) < 1e-3;
    const r = rr * radiusAt(a) * 0.975 * (ring ? 1 : 0.88 + j * 0.22);
    pos.setXYZ(i, Math.cos(a) * r, y + (ring ? 0 : (j - 0.5) * 0.3), Math.sin(a) * r);
  }
  geo = track(geo.toNonIndexed());
  geo.computeVertexNormals();
  const soil = C("#7A5434"), rock = C("#5D5853"), tint = new THREE.Color();
  faceColors(geo, (c, _x, y) => {
    const t = Math.min(1, Math.max(0, (-0.42 - y) / 2.4));
    c.copy(soil).lerp(rock, t);
    tint.set(rnd() < 0.5 ? "#000000" : "#ffffff");
    c.lerp(tint, 0.04);
  });
  return new THREE.Mesh(geo, track(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })));
}

export interface Stream {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  geo: THREE.BufferGeometry;
  /** Resting height of each vertex, for the shimmer. */
  baseY: number[];
  /** Where the stream leaves the island, for the waterfall. */
  end: THREE.Vector3;
}

/** The semi-transparent stream ribbon in its channel. */
export function buildStream(ctx: BuildContext): Stream {
  const mat = ctx.track(new THREE.MeshStandardMaterial({
    color: "#58AEE6", transparent: true, opacity: DAY.waterOpacity, roughness: 0.12, metalness: 0.05,
    emissive: "#16355E", emissiveIntensity: 0,
  }));
  const N = 140;
  const pts: { t: number; p: THREE.Vector3; tan: THREE.Vector3 }[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = streamCurve.getPointAt(t);
    if (radialFraction(p.x, p.z) > 0.995) continue;
    pts.push({ t, p, tan: streamCurve.getTangentAt(t) });
  }
  const verts: number[] = [], idx: number[] = [];
  pts.forEach(({ t, p, tan }, i) => {
    const nx = -tan.z, nz = tan.x, w = 0.36 * (0.85 + 0.15 * Math.sin(t * 11));
    const y = waterLevel(p.x, p.z);
    verts.push(p.x + nx * w, y, p.z + nz * w, p.x - nx * w, y, p.z - nz * w);
    if (i > 0) { const b = i * 2; idx.push(b - 2, b, b - 1, b - 1, b, b + 1); }
  });
  const geo = ctx.track(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  const baseY = verts.filter((_, i) => i % 3 === 1);
  return { mesh, mat, geo, baseY, end: pts[pts.length - 1].p };
}

export const PINE_GREENS = ["#2E6F40", "#357A4B", "#3F8553", "#2A6439"];

/** A three-tier pine on a short trunk, about 2 units tall before scaling. */
export function buildPine(ctx: BuildContext, scale: number, color: string): THREE.Group {
  const { rnd, track, flat } = ctx;
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.1, 0.42, 6)), ctx.trunkMat);
  trunk.position.y = 0.21;
  trunk.castShadow = true;
  g.add(trunk);
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.78 - 0.19 * i, 0.95, 7)),
      flat(new THREE.Color(color).offsetHSL(0, 0, i * 0.025)),
    );
    cone.position.y = 0.72 + i * 0.5;
    cone.rotation.y = rnd() * Math.PI;
    cone.castShadow = true;
    cone.receiveShadow = true;
    g.add(cone);
  }
  g.scale.setScalar(scale);
  return g;
}

export interface Tent {
  group: THREE.Group;
  tentMat: THREE.MeshStandardMaterial;
  doorMat: THREE.MeshStandardMaterial;
  /** The warm light inside, off by day. */
  light: THREE.PointLight;
}

/** The tent: an extruded triangle with a door, a ground sheet and a pole. Door faces +z. */
export function buildTent(ctx: BuildContext): Tent {
  const { track, flat } = ctx;
  const tentMat = flat("#E9A23B", { emissive: "#FFB04A", emissiveIntensity: 0 });
  const doorMat = track(new THREE.MeshStandardMaterial({ color: "#C7522A", emissive: "#FF8A3D", emissiveIntensity: 0, side: THREE.DoubleSide }));
  const light = new THREE.PointLight("#FFB45A", 0, 4.5, 1.8);
  const g = new THREE.Group();
  const shape = new THREE.Shape([new THREE.Vector2(-0.78, 0), new THREE.Vector2(0.78, 0), new THREE.Vector2(0, 1.02)]);
  const bodyGeo = track(new THREE.ExtrudeGeometry(shape, { depth: 1.6, bevelEnabled: false }));
  bodyGeo.translate(0, 0.04, -0.8);
  const body = new THREE.Mesh(bodyGeo, tentMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const door = new THREE.Mesh(
    track(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.3, 0), new THREE.Vector2(0.3, 0), new THREE.Vector2(0, 0.72)]))),
    doorMat,
  );
  door.position.set(0, 0.05, 0.805);
  g.add(door);
  const sheet = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 0.04, 2.05)), flat("#6B6660"));
  sheet.position.y = 0.02;
  sheet.receiveShadow = true;
  g.add(sheet);
  const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.02, 0.02, 1.25, 5)), flat("#3B2A1E"));
  pole.position.set(0, 0.62, 0.86);
  pole.rotation.x = 0.12;
  g.add(pole);
  light.position.set(0, 0.45, 0);
  g.add(light);
  return { group: g, tentMat, doorMat, light };
}

export interface Campfire {
  group: THREE.Group;
  /** Flame cones; userData holds { h, phase } for the flicker. */
  flames: THREE.Mesh[];
}

/** Stone ring, log teepee and three flame cones, centred on the origin. */
export function buildCampfire(ctx: BuildContext): Campfire {
  const { track, flat } = ctx;
  const g = new THREE.Group();
  const flames: THREE.Mesh[] = [];
  const stoneMat = flat("#8A8580"), stoneGeo = track(new THREE.DodecahedronGeometry(0.085, 0));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const s = new THREE.Mesh(stoneGeo, stoneMat);
    s.position.set(Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3);
    s.castShadow = true;
    g.add(s);
  }
  const logGeo = track(new THREE.CylinderGeometry(0.035, 0.04, 0.46, 5));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const log = new THREE.Mesh(logGeo, ctx.trunkMat);
    log.position.set(Math.cos(a) * 0.1, 0.14, Math.sin(a) * 0.1);
    log.rotation.set(Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75);
    log.castShadow = true;
    g.add(log);
  }
  ([["#FFD36B", 0.13, 0.42], ["#FF9A3D", 0.17, 0.55], ["#F2622E", 0.11, 0.66]] as const).forEach(([col, r, h], i) => {
    const f = new THREE.Mesh(track(new THREE.ConeGeometry(r, h, 6)), track(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 })));
    f.position.y = 0.12 + h / 2;
    f.userData = { h, phase: i * 1.7 };
    g.add(f);
    flames.push(f);
  });
  return { group: g, flames };
}

/** A faceted rock. Draws rnd for size, color, then two rotations. */
export function buildRock(ctx: BuildContext): THREE.Mesh {
  const { rnd, track, flat } = ctx;
  const r = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.1 + rnd() * 0.16, 0)), flat(rnd() < 0.5 ? "#8E8B86" : "#7A7671"));
  r.rotation.set(rnd() * 3, rnd() * 3, 0);
  r.castShadow = true;
  return r;
}
