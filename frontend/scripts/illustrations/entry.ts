// Runs inside headless Chromium (see ../render-illustrations.mjs). Builds one
// illustration at a time with three.js, renders it with the landing scene's
// day lighting onto a transparent canvas, crops to the drawn pixels and fits
// it into the target size. Everything is seeded, so output is repeatable.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DAY } from "../../src/components/landing/scene/params";
import { distToStream, heightAt, mulberry32, radiusAt, streamCurve } from "../../src/components/landing/scene/geometry";
import {
  PINE_GREENS, buildCampfire, buildIslandLip, buildIslandTop, buildIslandUnderside, buildPine, buildRock,
  buildStream, buildTent, createBuildContext, type BuildContext,
} from "../../src/components/landing/scene/builders";
import { ILLUSTRATIONS, type IllustrationSpec } from "../../src/components/ui/illustrationSet";

const RENDER = 1400; // working canvas, cropped down afterwards
const PAD = 0.05; // empty margin around the subject, as a fraction of the target

// ---------- subjects ----------

type Build = (ctx: BuildContext) => Promise<THREE.Object3D> | THREE.Object3D;

function tent(ctx: BuildContext) {
  const { group } = buildTent(ctx);
  group.rotation.y = 0.55; // door toward the camera
  return group;
}

function campfire(ctx: BuildContext) {
  const { group, flames } = buildCampfire(ctx);
  // Static and a little lower than the live fire, so the stones and logs read.
  for (const f of flames) {
    const { h } = f.userData as { h: number };
    f.scale.set(0.9, 0.72, 0.9);
    f.position.y = 0.12 + (h * 0.72) / 2;
  }
  return group;
}

function pine(ctx: BuildContext) {
  return buildPine(ctx, 1, PINE_GREENS[1]);
}

function pines(ctx: BuildContext) {
  const g = new THREE.Group();
  const spots: [number, number, number, string][] = [
    [0, 0, 1.25, PINE_GREENS[1]],
    [-1.05, 0.45, 0.95, PINE_GREENS[0]],
    [0.95, 0.55, 0.85, PINE_GREENS[2]],
    [-0.35, 1.1, 0.7, PINE_GREENS[3]],
  ];
  for (const [x, z, s, c] of spots) {
    const p = buildPine(ctx, s, c);
    p.position.set(x, 0, z);
    g.add(p);
  }
  return g;
}

function rocks(ctx: BuildContext) {
  const g = new THREE.Group();
  const spots: [number, number, number][] = [[0, 0, 1.9], [0.62, 0.32, 1.25], [-0.58, 0.38, 1.0], [0.15, 0.7, 0.8]];
  for (const [x, z, s] of spots) {
    const r = buildRock(ctx);
    r.scale.setScalar(s);
    r.position.set(x, 0.12 * s, z);
    g.add(r);
  }
  return g;
}

/** A low-poly bird with its wings up, built from a few faceted shapes. */
function birdMesh(ctx: BuildContext, wingLift = 0.5) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(ctx.track(new THREE.IcosahedronGeometry(0.32, 0)), ctx.flat("#3E4A5C"));
  body.scale.set(1.5, 0.7, 0.75);
  g.add(body);
  const head = new THREE.Mesh(ctx.track(new THREE.IcosahedronGeometry(0.16, 0)), ctx.flat("#3E4A5C"));
  head.position.set(0.5, 0.1, 0);
  g.add(head);
  const beak = new THREE.Mesh(ctx.track(new THREE.ConeGeometry(0.05, 0.16, 4)), ctx.flat("#E0855F"));
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.68, 0.08, 0);
  g.add(beak);
  const tail = new THREE.Mesh(ctx.track(new THREE.ConeGeometry(0.14, 0.34, 3)), ctx.flat("#2F3A4B"));
  tail.rotation.z = Math.PI / 2;
  tail.position.set(-0.6, 0.02, 0);
  g.add(tail);
  // A broad wing swept back toward the tail.
  const wingShape = new THREE.Shape([new THREE.Vector2(-0.3, 0), new THREE.Vector2(0.22, 0), new THREE.Vector2(-0.32, 0.72)]);
  const wingGeo = ctx.track(new THREE.ShapeGeometry(wingShape));
  const wingMat = ctx.flat("#55627A", { side: THREE.DoubleSide });
  for (const side of [1, -1]) {
    const w = new THREE.Mesh(wingGeo, wingMat);
    w.rotation.x = side * (Math.PI / 2 - wingLift);
    w.position.set(0, 0.08, 0.1 * side);
    g.add(w);
  }
  return g;
}

function bird(ctx: BuildContext) {
  const g = birdMesh(ctx, 0.45);
  // Flying toward the viewer and a little to the side, so both wings show in a shallow V.
  g.rotation.set(0.18, -0.45, 0.08);
  return g;
}

function birds(ctx: BuildContext) {
  const g = new THREE.Group();
  const flock: [number, number, number, number, number][] = [
    [0, 0.2, 0, 1, 0.45],
    [-1.5, -0.35, 0.5, 0.72, 0.25],
    [1.35, 0.7, -0.5, 0.6, 0.65],
  ];
  for (const [x, y, z, s, lift] of flock) {
    const b = birdMesh(ctx, lift);
    b.scale.setScalar(s);
    b.position.set(x, y, z);
    b.rotation.set(0.18, -0.45, 0.08);
    g.add(b);
  }
  return g;
}

/** The landing island in miniature: same builders, a lighter scatter of pines and rocks. */
function island(ctx: BuildContext) {
  const g = new THREE.Group();
  g.add(buildIslandTop(ctx), buildIslandLip(ctx), buildIslandUnderside(ctx), buildStream(ctx).mesh);
  const TENT = new THREE.Vector3(0.55, 0, -1.35);
  const t = buildTent(ctx).group;
  t.position.set(TENT.x, heightAt(TENT.x, TENT.z), TENT.z);
  t.rotation.y = Math.atan2(12 - TENT.x, 14 - TENT.z);
  g.add(t);
  const FIRE = new THREE.Vector3(1.35, heightAt(1.35, -0.35), -0.35);
  const f = buildCampfire(ctx).group;
  f.position.copy(FIRE);
  g.add(f);
  for (let i = 0; i < 7; i++) {
    const tt = 0.1 + ctx.rnd() * 0.8, p = streamCurve.getPointAt(tt), tan = streamCurve.getTangentAt(tt);
    const side = ctx.rnd() < 0.5 ? 1 : -1, off = 0.5 + ctx.rnd() * 0.25;
    const x = p.x - tan.z * side * off, z = p.z + tan.x * side * off;
    const r = buildRock(ctx);
    r.position.set(x, heightAt(x, z) + 0.04, z);
    g.add(r);
  }
  const spots: { x: number; z: number }[] = [];
  let tries = 0;
  while (spots.length < 11 && tries++ < 4000) {
    const a = ctx.rnd() * Math.PI * 2, fr = 0.55 + ctx.rnd() * 0.33, R = radiusAt(a);
    const x = Math.cos(a) * R * fr, z = Math.sin(a) * R * fr;
    if (distToStream(x, z) < 0.95) continue;
    if (Math.hypot(x - TENT.x, z - TENT.z) < 1.9 || Math.hypot(x - FIRE.x, z - FIRE.z) < 1.7) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 1.05)) continue;
    spots.push({ x, z });
  }
  for (const s of spots) {
    const tree = buildPine(ctx, 0.75 + ctx.rnd() * 0.5, PINE_GREENS[Math.floor(ctx.rnd() * PINE_GREENS.length)]);
    tree.position.set(s.x, heightAt(s.x, s.z) - 0.02, s.z);
    g.add(tree);
  }
  return g;
}

// ---------- animals (Gobkit Free Animal Pack Vol.4, CC0) ----------

const loader = new GLTFLoader();

/**
 * Animals in the CampBuddy palette: the pack's atlas is bright and saturated,
 * so each animal gets its colour multiplied toward a muted, natural tint and a
 * little less saturation. Flat shading matches the island's facets.
 */
const ANIMAL_TINT: Record<string, { tint: string; turn: number; idle: number }> = {
  // turn: the rigs face +z; the camera sits ~40° round to +x, so a small
  // negative turn shows a three-quarter side view instead of a head-on face.
  fox: { tint: "#EBD3C2", turn: -0.35, idle: 0.4 },
  hare: { tint: "#E6DCCF", turn: -0.35, idle: 0.3 },
  squirrel: { tint: "#E8D6C8", turn: -0.35, idle: 0.5 },
  doe: { tint: "#E8DACA", turn: -0.35, idle: 0.6 },
  goose: { tint: "#E3E6E2", turn: -0.45, idle: 0.35 },
};

async function animal(name: string): Promise<THREE.Object3D> {
  const file = name[0].toUpperCase() + name.slice(1);
  const buf = await (await fetch(`/gobkit/${file}.glb`)).arrayBuffer();
  const gltf = await loader.parseAsync(buf, "/gobkit/");
  const root = gltf.scene;
  const conf = ANIMAL_TINT[name];
  const clip = THREE.AnimationClip.findByName(gltf.animations, "idle");
  if (clip) {
    const mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(clip).play();
    mixer.update(conf.idle); // a fixed moment of the idle loop
  }
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    m.material = mats.map((mat) => {
      const std = (mat as THREE.MeshStandardMaterial).clone();
      std.flatShading = true;
      std.color = new THREE.Color(conf.tint);
      std.roughness = 0.9;
      std.metalness = 0;
      std.needsUpdate = true;
      return std;
    })[0];
    m.frustumCulled = false;
  });
  root.rotation.y = conf.turn;
  return root;
}

const BUILDERS: Record<string, Build> = {
  island, tent, campfire, pine, pines, rocks, bird, birds,
};

// ---------- rendering ----------

const canvas = document.createElement("canvas");
canvas.width = RENDER;
canvas.height = RENDER;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = DAY.exposure;

function lights(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight(DAY.hemiSky, DAY.hemiGround, DAY.hemiIntensity));
  const sun = new THREE.DirectionalLight(DAY.sunColor, DAY.sunIntensity);
  sun.position.set(...DAY.sunPosition);
  scene.add(sun);
}

/** Fixed three-quarter view, framed on the object's bounding sphere. */
function frame(obj: THREE.Object3D) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj, true);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const dir = new THREE.Vector3(1, 0.62, 1.2).normalize();
  const dist = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(11))) * 1.15;
  // Near and far follow the subject: the animal rigs are in centimetre-ish units.
  const camera = new THREE.PerspectiveCamera(22, 1, dist / 100, dist + sphere.radius * 4);
  camera.position.copy(sphere.center).addScaledVector(dir, dist);
  camera.lookAt(sphere.center);
  return camera;
}

/** Bounding box of pixels with any alpha. */
function alphaBounds(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const data = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

async function renderOne(spec: IllustrationSpec) {
  const ctx = createBuildContext(mulberry32(7 + spec.name.length * 31));
  const obj = spec.source === "gobkit" ? await animal(spec.name) : await BUILDERS[spec.name](ctx);
  const scene = new THREE.Scene();
  lights(scene);
  scene.add(obj);
  const camera = frame(obj);
  if ((window as unknown as { DEBUG?: boolean }).DEBUG) {
    const bx = new THREE.Box3().setFromObject(obj, true);
    let meshes = 0; obj.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; });
    console.log(spec.name, 'box', JSON.stringify(bx.min), JSON.stringify(bx.max), 'meshes', meshes, 'cam', JSON.stringify(camera.position));
  }
  renderer.render(scene, camera);

  // Crop to what was drawn.
  const raw = document.createElement("canvas");
  raw.width = RENDER;
  raw.height = RENDER;
  const rctx = raw.getContext("2d", { willReadFrequently: true })!;
  rctx.drawImage(canvas, 0, 0);
  const b = alphaBounds(rctx, RENDER, RENDER);
  if (!b) throw new Error(`${spec.name}: nothing rendered`);

  const out: Record<string, string> = {};
  for (const scale of [1, 2]) {
    const W = spec.width * scale, H = spec.height * scale;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const cx = c.getContext("2d")!;
    cx.imageSmoothingEnabled = true;
    cx.imageSmoothingQuality = "high";
    const fit = Math.min((W * (1 - 2 * PAD)) / b.w, (H * (1 - 2 * PAD)) / b.h);
    const dw = b.w * fit, dh = b.h * fit;
    // Centred horizontally; sat on the bottom margin so things stand on the ground line.
    cx.drawImage(raw, b.x, b.y, b.w, b.h, (W - dw) / 2, H - H * PAD - dh, dw, dh);
    const suffix = scale === 1 ? "" : "@2x";
    out[`${spec.name}${suffix}.png`] = c.toDataURL("image/png");
    out[`${spec.name}${suffix}.webp`] = c.toDataURL("image/webp", 0.86);
  }
  scene.remove(obj);
  return out;
}

/** All illustrations on one labelled sheet, for review. */
function sheet(images: Record<string, HTMLImageElement>) {
  const cols = 4, cell = 300, label = 28;
  const rows = Math.ceil(ILLUSTRATIONS.length / cols);
  const c = document.createElement("canvas");
  c.width = cols * cell;
  c.height = rows * (cell + label);
  const cx = c.getContext("2d")!;
  cx.fillStyle = "#EEF5FA";
  cx.fillRect(0, 0, c.width, c.height);
  ILLUSTRATIONS.forEach((spec, i) => {
    const img = images[spec.name];
    const x = (i % cols) * cell, y = Math.floor(i / cols) * (cell + label);
    const fit = Math.min((cell - 30) / img.width, (cell - 30) / img.height);
    cx.drawImage(img, x + (cell - img.width * fit) / 2, y + (cell - img.height * fit) / 2, img.width * fit, img.height * fit);
    cx.fillStyle = "#13301F";
    cx.font = "600 15px monospace";
    cx.textAlign = "center";
    cx.fillText(spec.name, x + cell / 2, y + cell + 18);
  });
  return c.toDataURL("image/png");
}

declare global {
  interface Window {
    renderAll: () => Promise<Record<string, string>>;
  }
}

window.renderAll = async () => {
  const files: Record<string, string> = {};
  const images: Record<string, HTMLImageElement> = {};
  for (const spec of ILLUSTRATIONS) {
    const out = await renderOne(spec);
    Object.assign(files, out);
    const img = new Image();
    img.src = out[`${spec.name}@2x.png`];
    await img.decode();
    images[spec.name] = img;
  }
  files["__sheet.png"] = sheet(images);
  return files;
};
