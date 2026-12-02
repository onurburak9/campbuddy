// Reference only: scratch ports of the hero builders and the Gobkit loader used for the approved mockups (issue #115). Not product code.
// Scratch ports of the hero's builders (frontend/src/components/landing/scene/createScene.ts)
// plus a mini-island, a code-built bird and Gobkit animal loading. Mock-only code.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export const DAY = {
  hemiSky: "#DDEFFF", hemiGround: "#6B8F5E", hemiIntensity: 1.15,
  sunColor: "#FFF1D8", sunIntensity: 2.4, sunPosition: [9, 14, 7],
  fireIntensity: 0.7, tentLight: 0, tentEmissive: 0, doorEmissive: 0, exposure: 1.0,
};
export const NIGHT = {
  hemiSky: "#2B3B6E", hemiGround: "#0B1024", hemiIntensity: 0.32,
  sunColor: "#9FB3FF", sunIntensity: 0.5, sunPosition: [-9, 14, -7],
  fireIntensity: 3.4, tentLight: 1.7, tentEmissive: 0.42, doorEmissive: 1.1, exposure: 1.12,
};

export function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, ...extra });

function faceColors(geo, pick) {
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
const shadowy = (o) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };

// ---------- pine ----------
export const PINE_GREENS = ["#2E6F40", "#357A4B", "#3F8553", "#2A6439"];
export function pine(rnd, scale = 1, color = PINE_GREENS[1]) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.42, 6), flat("#5B3A24"));
  trunk.position.y = 0.21; g.add(trunk);
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.78 - 0.19 * i, 0.95, 7), flat(new THREE.Color(color).offsetHSL(0, 0, i * 0.025)));
    cone.position.y = 0.72 + i * 0.5; cone.rotation.y = rnd() * Math.PI; g.add(cone);
  }
  g.scale.setScalar(scale);
  return shadowy(g);
}

// ---------- tent ----------
export function tent(mode) {
  const g = new THREE.Group();
  const tentMat = flat("#E9A23B", { emissive: "#FFB04A", emissiveIntensity: mode.tentEmissive });
  const doorMat = new THREE.MeshStandardMaterial({ color: "#C7522A", emissive: "#FF8A3D", emissiveIntensity: mode.doorEmissive, side: THREE.DoubleSide });
  const shape = new THREE.Shape([new THREE.Vector2(-0.78, 0), new THREE.Vector2(0.78, 0), new THREE.Vector2(0, 1.02)]);
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: 1.6, bevelEnabled: false });
  bodyGeo.translate(0, 0.04, -0.8);
  g.add(new THREE.Mesh(bodyGeo, tentMat));
  const door = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.3, 0), new THREE.Vector2(0.3, 0), new THREE.Vector2(0, 0.72)])), doorMat);
  door.position.set(0, 0.05, 0.805); g.add(door);
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.04, 2.05), flat("#6B6660"));
  sheet.position.y = 0.02; g.add(sheet);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.25, 5), flat("#3B2A1E"));
  pole.position.set(0, 0.62, 0.86); pole.rotation.x = 0.12; g.add(pole);
  if (mode.tentLight > 0) { const l = new THREE.PointLight("#FFB45A", mode.tentLight, 4.5, 1.8); l.position.set(0, 0.45, 0); g.add(l); }
  shadowy(g); door.castShadow = false;
  return g;
}
export function emptyPitch() {
  const g = new THREE.Group();
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.04, 2.05), flat("#6B6660"));
  sheet.position.y = 0.02; g.add(sheet);
  for (const [x, z] of [[-0.85, -0.95], [0.85, -0.95], [-0.85, 0.95], [0.85, 0.95]]) {
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 4), flat("#3B2A1E"));
    peg.position.set(x, 0.08, z); g.add(peg);
  }
  return shadowy(g);
}

// ---------- campfire (static flames) ----------
export function campfire(mode, { light = true } = {}) {
  const g = new THREE.Group();
  const stoneMat = flat("#8A8580"), stoneGeo = new THREE.DodecahedronGeometry(0.085, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, s = new THREE.Mesh(stoneGeo, stoneMat);
    s.position.set(Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3); g.add(s);
  }
  const logGeo = new THREE.CylinderGeometry(0.035, 0.04, 0.46, 5), trunkMat = flat("#5B3A24");
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4, log = new THREE.Mesh(logGeo, trunkMat);
    log.position.set(Math.cos(a) * 0.1, 0.14, Math.sin(a) * 0.1);
    log.rotation.set(Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75); g.add(log);
  }
  shadowy(g);
  [["#FFD36B", 0.13, 0.42, 1.04], ["#FF9A3D", 0.17, 0.55, 0.96], ["#F2622E", 0.11, 0.66, 1.08]].forEach(([col, r, h, s], i) => {
    const f = new THREE.Mesh(new THREE.ConeGeometry(r, h * s, 6), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 }));
    f.position.y = 0.12 + (h * s) / 2; f.rotation.y = i * 0.9; g.add(f);
  });
  if (light) { const l = new THREE.PointLight("#FF8A3D", mode.fireIntensity, 7.5, 1.5); l.position.set(0, 0.45, 0); g.add(l); }
  return g;
}

export function rock(rnd, size = 0.18) {
  const r = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), flat(rnd() < 0.5 ? "#8E8B86" : "#7A7671"));
  r.rotation.set(rnd() * 3, rnd() * 3, 0); r.position.y = size * 0.55;
  return shadowy(r);
}
export function logSeat() {
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.9, 7), flat("#6B4429"));
  log.rotation.set(0, 0, Math.PI / 2); log.position.y = 0.12;
  return shadowy(log);
}

// ---------- small nature props, same primitives and greens as the island ----------
const BUSH_GREENS = ["#4E9A57", "#5FA463", "#55985A"];
export function bush(rnd, scale = 1) {
  const g = new THREE.Group();
  [[0, 0.2, 0, 0.3], [0.26, 0.15, 0.08, 0.22], [-0.22, 0.13, 0.1, 0.19], [0.05, 0.14, 0.24, 0.17]].forEach(([x, y, z, rr], i) => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(rr, 0), flat(new THREE.Color(BUSH_GREENS[i % 3]).offsetHSL(0, 0, (rnd() - 0.5) * 0.04)));
    m.position.set(x, y, z); m.scale.y = 0.82; m.rotation.set(rnd() * 3, rnd() * 3, 0); g.add(m);
  });
  g.scale.setScalar(scale);
  return shadowy(g);
}
export function tuft(rnd, scale = 1) {
  const g = new THREE.Group(), mat = flat("#5FA463");
  for (let i = 0; i < 4; i++) {
    const h = 0.16 + rnd() * 0.1, blade = new THREE.Mesh(new THREE.ConeGeometry(0.028, h, 3), mat);
    const a = (i / 4) * Math.PI * 2 + rnd();
    blade.position.set(Math.cos(a) * 0.04, h / 2, Math.sin(a) * 0.04); blade.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); g.add(blade);
  }
  g.scale.setScalar(scale);
  return shadowy(g);
}
export function stump() {
  const g = new THREE.Group();
  const bark = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 0.26, 7), flat("#5B3A24"));
  bark.position.y = 0.13; g.add(bark);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 7), flat("#C9A27A"));
  top.position.y = 0.266; g.add(top);
  return shadowy(g);
}

// ---------- mini island (no stream) ----------
export function miniIsland(rnd, R = 2.6, depth = 2.0) {
  const radiusAt = (a) => R * (1 + 0.1 * Math.sin(2 * a + 0.5) + 0.07 * Math.sin(3 * a + 2.1) + 0.04 * Math.sin(5 * a + 0.3));
  const dome = 0.12;
  const heightAt = (x, z) => { const rr = Math.hypot(x, z) / radiusAt(Math.atan2(z, x)); return dome * (1 - rr * rr); };
  const island = new THREE.Group();
  {
    let geo = new THREE.PlaneGeometry(2, 2, 26, 26);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i), v = pos.getY(i);
      const dx = u * Math.sqrt(1 - (v * v) / 2), dz = v * Math.sqrt(1 - (u * u) / 2);
      const a = Math.atan2(-dz, dx), rr = Math.hypot(dx, dz);
      const X = Math.cos(a) * rr * radiusAt(a), Z = Math.sin(a) * rr * radiusAt(a);
      const edge = Math.max(Math.abs(u), Math.abs(v)) > 0.999;
      pos.setXYZ(i, X, heightAt(X, Z) + (edge ? 0 : (rnd() - 0.5) * 0.06), Z);
    }
    geo = geo.toNonIndexed(); geo.computeVertexNormals();
    const greens = ["#5FA463", "#68AD69", "#55985A", "#73B370"].map((h) => new THREE.Color(h));
    faceColors(geo, (c) => c.copy(greens[Math.floor(rnd() * greens.length)]).offsetHSL(0, 0, (rnd() - 0.5) * 0.04));
    const top = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
    top.receiveShadow = true; island.add(top);
  }
  {
    let geo = new THREE.CylinderGeometry(1, 1, 0.3, 56, 1, true);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x);
      const r = radiusAt(a) * (y > 0 ? 1 : 0.975);
      pos.setXYZ(i, Math.cos(a) * r, y - 0.15, Math.sin(a) * r);
    }
    geo = geo.toNonIndexed(); geo.computeVertexNormals();
    const lip = new THREE.Mesh(geo, flat("#4C8F53")); lip.receiveShadow = true; island.add(lip);
  }
  {
    let geo = new THREE.ConeGeometry(1, depth, 16, 4, true);
    geo.rotateX(Math.PI); geo.translate(0, -0.3 - depth / 2, 0);
    const pos = geo.attributes.position;
    const hash3 = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const a = Math.atan2(z, x), rr = Math.hypot(x, z);
      const j = hash3(Math.round(x * 1000), Math.round(y * 1000), Math.round(z * 1000));
      const ring = Math.abs(y + 0.3) < 1e-3;
      const r = rr * radiusAt(a) * 0.975 * (ring ? 1 : 0.88 + j * 0.22);
      pos.setXYZ(i, Math.cos(a) * r, y + (ring ? 0 : (j - 0.5) * 0.22), Math.sin(a) * r);
    }
    geo = geo.toNonIndexed(); geo.computeVertexNormals();
    const soil = new THREE.Color("#7A5434"), rk = new THREE.Color("#5D5853"), tint = new THREE.Color();
    faceColors(geo, (c, _x, y) => {
      const t = Math.min(1, Math.max(0, (-0.3 - y) / (depth * 0.75)));
      c.copy(soil).lerp(rk, t); tint.set(rnd() < 0.5 ? "#000000" : "#ffffff"); c.lerp(tint, 0.04);
    });
    island.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })));
  }
  return { island, heightAt, radiusAt };
}

// ---------- code-built flying bird ----------
/** A gull in glide: white body, wings bent in an M with grey tips. */
export function bird({ body = "#F1EFE8", tip = "#5E6A76", beakColor = "#E9A23B" } = {}) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), flat(body));
  b.scale.set(0.8, 0.62, 1.95); g.add(b);
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), flat(body));
  head.position.set(0, 0.07, 0.36); g.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.11, 4), flat(beakColor));
  beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.06, 0.5); g.add(beak);
  const slab = (pts) => { const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.025, bevelEnabled: false }); geo.rotateX(Math.PI / 2); return geo; };
  const innerGeo = slab([[0, 0.17], [0.52, 0.12], [0.52, -0.14], [0, -0.17]]);
  const outerGeo = slab([[0, 0.12], [0.55, -0.06], [0.42, -0.16], [0, -0.14]]);
  const innerMat = flat(new THREE.Color(body).offsetHSL(0, 0, -0.05), { side: THREE.DoubleSide });
  const outerMat = flat(tip, { side: THREE.DoubleSide });
  for (const s of [1, -1]) {
    const shoulder = new THREE.Group(); shoulder.position.set(s * 0.1, 0.05, 0.02); shoulder.scale.x = s; shoulder.rotation.z = s * 0.32;
    shoulder.add(new THREE.Mesh(innerGeo, innerMat));
    const wrist = new THREE.Group(); wrist.position.x = 0.5; wrist.rotation.z = -0.55; shoulder.add(wrist);
    wrist.add(new THREE.Mesh(outerGeo, outerMat));
    g.add(shoulder);
  }
  const tail = new THREE.Mesh(slab([[-0.12, 0], [0.12, 0], [0, 0.3]]), innerMat);
  tail.rotation.y = Math.PI; tail.position.set(0, 0.02, -0.32); g.add(tail);
  return shadowy(g);
}

// ---------- Gobkit animals, flattened to per-face colors (no texture) ----------
const loader = new GLTFLoader();
const pxCache = new Map();
function texPixels(tex) {
  if (pxCache.has(tex.image)) return pxCache.get(tex.image);
  const img = tex.image, c = document.createElement("canvas");
  c.width = img.width; c.height = img.height; const g = c.getContext("2d");
  g.drawImage(img, 0, 0);
  const px = { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data };
  pxCache.set(tex.image, px); return px;
}
/** Palette pull: soften saturation; hot reds lean toward the tent/campfire oranges. */
export function paletteTint(c, { sat = 0.8 } = {}) {
  const hsl = {}; c.getHSL(hsl);
  let h = hsl.h;
  if (hsl.s > 0.35 && (h < 0.04 || h > 0.96)) h = 0.03; // crimson -> rust
  c.setHSL(h, hsl.s * sat, hsl.l);
}
export async function animal(name, { pack = "animals", clip = "idle", frame = 8, length = 1, tint = true } = {}) {
  const g = await loader.loadAsync(`./packs/${pack}/${name}.glb`);
  const root = g.scene;
  const meshes = []; root.traverse((o) => o.isMesh && meshes.push(o));
  for (const o of meshes) {
    const px = texPixels(o.material.map), flipY = o.material.map.flipY;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const uv = geo.attributes.uv, cnt = geo.attributes.position.count, col = new Float32Array(cnt * 3), c = new THREE.Color();
    for (let i = 0; i < cnt; i += 3) {
      const u = (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3, v = (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3;
      const x = Math.min(px.w - 1, Math.max(0, Math.floor(u * px.w))), y = Math.min(px.h - 1, Math.max(0, Math.floor((flipY ? 1 - v : v) * px.h)));
      const k = (y * px.w + x) * 4;
      c.setRGB(px.d[k] / 255, px.d[k + 1] / 255, px.d[k + 2] / 255, THREE.SRGBColorSpace);
      if (tint) paletteTint(c);
      for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (i + j) * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.deleteAttribute("uv");
    o.geometry = geo;
    o.material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
  }
  const mixer = new THREE.AnimationMixer(root);
  const a = THREE.AnimationClip.findByName(g.animations, clip);
  if (a) { mixer.clipAction(a).play(); mixer.setTime(frame / 24); }
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root, true), size = box.getSize(new THREE.Vector3());
  const holder = new THREE.Group(); holder.add(root);
  root.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  holder.scale.setScalar(length / size.y); // `length` = target height
  holder.userData.mixer = mixer; holder.userData.clips = g.animations;
  return holder;
}
