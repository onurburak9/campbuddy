// Runs inside headless Chromium (see ../render-illustrations.mjs). For each
// illustration it stages the scene twice, lit for day and for night, from the
// landing camera's angle; crops both to the union of what they drew, so nothing
// moves when the mode changes; and fits that into the box from illustrationSet.
// Everything is seeded, so output is repeatable.
// Design: docs/superpowers/specs/2026-12-01-low-poly-illustrations-design.md ("Look").
import * as THREE from "three";
import { DAY, NIGHT, type ModeParams } from "../../src/components/landing/scene/params";
import { mulberry32 } from "../../src/components/landing/scene/geometry";
import { createBuildContext } from "../../src/components/landing/scene/builders";
import {
  ILLUSTRATIONS, ILLUSTRATION_MODES, illustrationFile, type IllustrationMode, type IllustrationSpec,
} from "../../src/components/ui/illustrationSet";
import { CAMERA_DIR, buildScene } from "./scenes";

const RENDER = 1600; // working canvas, cropped down afterwards
const FOV = 32;
const PAD = 0.03; // empty margin inside the box, as a fraction of its size
const PARAMS: Record<IllustrationMode, ModeParams> = { day: DAY, night: NIGHT };

const canvas = document.createElement("canvas");
canvas.width = RENDER;
canvas.height = RENDER;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: false });
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

/** Sun, sky and shadow plane from params.ts; at night, the moon fill and warm key on top. */
function light(scene: THREE.Scene, subject: THREE.Object3D, mode: IllustrationMode) {
  const M = PARAMS[mode];
  const box = new THREE.Box3().setFromObject(subject, true);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const c = sphere.center;
  scene.add(new THREE.HemisphereLight(M.hemiSky, M.hemiGround, M.hemiIntensity));
  const sun = new THREE.DirectionalLight(M.sunColor, M.sunIntensity);
  sun.position.copy(c).add(new THREE.Vector3(...M.sunPosition));
  sun.target.position.copy(c);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const r = sphere.radius * 1.6;
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 60 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  if (mode === "night") {
    // Under the landing scene's night lights alone, anything on a plain background goes black.
    scene.add(new THREE.HemisphereLight("#3A4C85", "#0B1024", 0.7));
    const moon = new THREE.DirectionalLight("#B8C6FF", 0.9);
    moon.position.copy(c).addScaledVector(CAMERA_DIR, 10).add(new THREE.Vector3(-6, 4, 0));
    moon.target.position.copy(c);
    scene.add(moon, moon.target);
    const key = new THREE.PointLight("#FF9E4A", 0.9, 0, 1.2);
    key.position.copy(c).add(new THREE.Vector3(1.8, 0.1, 1.4));
    scene.add(key);
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: mode === "night" ? 0.22 : 0.2 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = box.min.y + 0.001;
  ground.receiveShadow = true;
  scene.add(ground);
  renderer.toneMappingExposure = M.exposure;
  return sphere;
}

/** The landing camera's direction and FOV, framed on the subject's bounding sphere. */
function camera(sphere: THREE.Sphere) {
  const dist = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(FOV) / 2)) * 1.02;
  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.1, dist + sphere.radius * 4);
  cam.position.copy(sphere.center).addScaledVector(CAMERA_DIR, dist);
  cam.lookAt(sphere.center);
  return cam;
}

interface Bounds { x: number; y: number; w: number; h: number }

/** Bounding box of pixels with any alpha. */
function alphaBounds(ctx: CanvasRenderingContext2D): Bounds | null {
  const data = ctx.getImageData(0, 0, RENDER, RENDER).data;
  let x0 = RENDER, y0 = RENDER, x1 = -1, y1 = -1;
  for (let y = 0; y < RENDER; y++) {
    for (let x = 0; x < RENDER; x++) {
      if (data[(y * RENDER + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function union(a: Bounds, b: Bounds): Bounds {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** One mode of one illustration, drawn onto a working canvas. The camera comes from the day pass. */
async function draw(spec: IllustrationSpec, mode: IllustrationMode, cam?: THREE.PerspectiveCamera) {
  // Same seed for both modes, so day and night are the same shapes.
  const ctx = createBuildContext(mulberry32(7 + spec.name.length * 31));
  const subject = await buildScene(spec.name, ctx, PARAMS[mode]);
  const scene = new THREE.Scene();
  scene.add(subject);
  subject.updateMatrixWorld(true);
  const sphere = light(scene, subject, mode);
  const view = cam ?? camera(sphere);
  renderer.render(scene, view);
  const raw = document.createElement("canvas");
  raw.width = RENDER;
  raw.height = RENDER;
  const rctx = raw.getContext("2d", { willReadFrequently: true })!;
  rctx.drawImage(canvas, 0, 0);
  const bounds = alphaBounds(rctx);
  if (!bounds) throw new Error(`${spec.name} (${mode}): nothing rendered`);
  return { raw, bounds, cam: view };
}

async function renderOne(spec: IllustrationSpec) {
  const day = await draw(spec, "day");
  const night = await draw(spec, "night", day.cam);
  const b = union(day.bounds, night.bounds);
  const out: Record<string, string> = {};
  for (const [mode, raw] of [["day", day.raw], ["night", night.raw]] as const) {
    for (const scale of [1, 2] as const) {
      const W = spec.width * scale, H = spec.height * scale;
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const cx = c.getContext("2d")!;
      cx.imageSmoothingEnabled = true;
      cx.imageSmoothingQuality = "high";
      const fit = Math.min((W * (1 - 2 * PAD)) / b.w, (H * (1 - 2 * PAD)) / b.h);
      const dw = b.w * fit, dh = b.h * fit;
      // Centred across, sat on the bottom margin so the scene stands on the slot's floor.
      cx.drawImage(raw, b.x, b.y, b.w, b.h, (W - dw) / 2, H - H * PAD - dh, dw, dh);
      out[illustrationFile(spec.name, mode, scale, "png")] = c.toDataURL("image/png");
      out[illustrationFile(spec.name, mode, scale, "webp")] = c.toDataURL("image/webp", 0.86);
    }
  }
  // The drawn aspect (height / width), so a box can be sized to fit without empty bands.
  return { files: out, aspect: b.h / b.w };
}

/** Every illustration, day above night, on one labelled sheet for review. */
async function sheet(files: Record<string, string>) {
  const cols = 5, cell = 260, label = 24;
  const rows = Math.ceil(ILLUSTRATIONS.length / cols);
  const c = document.createElement("canvas");
  c.width = cols * cell;
  c.height = rows * (cell * 2 + label);
  const cx = c.getContext("2d")!;
  cx.fillStyle = "#FAF9F6";
  cx.fillRect(0, 0, c.width, c.height);
  for (const [i, spec] of ILLUSTRATIONS.entries()) {
    const x = (i % cols) * cell, y = Math.floor(i / cols) * (cell * 2 + label);
    for (const [j, mode] of ILLUSTRATION_MODES.entries()) {
      cx.fillStyle = mode === "day" ? "#BFE0F7" : "#0C1230";
      cx.fillRect(x, y + j * cell, cell, cell);
      const img = new Image();
      img.src = files[illustrationFile(spec.name, mode, 2, "png")];
      await img.decode();
      const fit = Math.min((cell - 24) / img.width, (cell - 24) / img.height);
      cx.drawImage(img, x + (cell - img.width * fit) / 2, y + j * cell + (cell - img.height * fit) / 2, img.width * fit, img.height * fit);
    }
    cx.fillStyle = "#FAF9F6";
    cx.fillRect(x, y + cell * 2, cell, label);
    cx.fillStyle = "#13301F";
    cx.font = "600 14px monospace";
    cx.textAlign = "center";
    cx.fillText(spec.name, x + cell / 2, y + cell * 2 + 17);
  }
  return c.toDataURL("image/jpeg", 0.86);
}

declare global {
  interface Window {
    renderAll: (only?: string[]) => Promise<{ files: Record<string, string>; aspects: Record<string, number> }>;
  }
}

window.renderAll = async (only) => {
  const files: Record<string, string> = {};
  const aspects: Record<string, number> = {};
  for (const spec of ILLUSTRATIONS) {
    if (only && !only.includes(spec.name)) continue;
    const r = await renderOne(spec);
    Object.assign(files, r.files);
    aspects[spec.name] = r.aspect;
  }
  if (!only) files["__sheet.jpg"] = await sheet(files);
  return { files, aspects };
};
