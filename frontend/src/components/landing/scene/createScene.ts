import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { DAY, NIGHT, mix, smoothstep, stepMode } from "./params";
import {
  CARVE_DEPTH, baseHeight, distToStream, hash3, heightAt, mulberry32, radialFraction, radiusAt,
  streamCurve, waterLevel,
} from "./geometry";
import { arcPoint, arcVisibility, type Arc } from "./sky";
import { sceneLayout } from "./layout";

export interface SceneOptions {
  night: boolean;
  reduceMotion: boolean;
  /** Touch screens: no drag-to-rotate, so swipes scroll the page. */
  coarsePointer: boolean;
}

export interface CampsiteSceneController {
  setNight(night: boolean): void;
  resize(width: number, height: number): void;
  start(): void;
  stop(): void;
  dispose(): void;
}

type Disposable = { dispose(): void };

/**
 * Builds the floating campsite: an irregular low-poly island with a stream,
 * pines, a tent and a campfire, under a day/night sky. Everything is made
 * from three.js primitives; there are no external assets.
 *
 * Throws if WebGL is unavailable; callers fall back to the plain sky.
 */
export function createCampsiteScene(canvas: HTMLCanvasElement, options: SceneOptions): CampsiteSceneController {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const disposables: Disposable[] = [];
  const track = <T extends Disposable>(d: T): T => { disposables.push(d); return d; };
  const C = (hex: string) => new THREE.Color(hex);
  const rnd = mulberry32(11);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
  camera.position.set(12, 8.5, 14);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.enableZoom = false; // the page must keep scrolling
  controls.autoRotate = !options.reduceMotion;
  controls.autoRotateSpeed = 0.45;
  controls.minPolarAngle = 0.55;
  controls.maxPolarAngle = 1.32;
  if (options.coarsePointer) {
    controls.enabled = false;
    canvas.style.touchAction = "pan-y"; // OrbitControls sets "none"; give swipes back to the page
  }

  const flat = (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}) =>
    track(new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, ...extra }));

  function faceColors(geo: THREE.BufferGeometry, pick: (c: THREE.Color, x: number, y: number, z: number) => void) {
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

  const island = new THREE.Group();
  scene.add(island);

  // ---------- island: grassy top ----------
  {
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
    island.add(top);
  }
  // ---------- island: grass lip ----------
  {
    let geo: THREE.BufferGeometry = new THREE.CylinderGeometry(1, 1, 0.42, 80, 1, true);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x);
      const r = radiusAt(a) * (y > 0 ? 1 : 0.975);
      pos.setXYZ(i, Math.cos(a) * r, y - 0.21, Math.sin(a) * r);
    }
    geo = track(geo.toNonIndexed());
    geo.computeVertexNormals();
    const lip = new THREE.Mesh(geo, flat("#4C8F53"));
    lip.receiveShadow = true;
    island.add(lip);
  }
  // ---------- island: soil and rock underside ----------
  {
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
    island.add(new THREE.Mesh(geo, track(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }))));
  }

  // ---------- stream ----------
  const waterMat = track(new THREE.MeshStandardMaterial({
    color: "#58AEE6", transparent: true, opacity: DAY.waterOpacity, roughness: 0.12, metalness: 0.05,
    emissive: "#16355E", emissiveIntensity: 0,
  }));
  const water = (() => {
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
    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, waterMat);
    mesh.receiveShadow = true;
    island.add(mesh);
    const baseY = verts.filter((_, i) => i % 3 === 1);
    return { geo, baseY, end: pts[pts.length - 1].p };
  })();

  // ---------- pines ----------
  const pineGreens = ["#2E6F40", "#357A4B", "#3F8553", "#2A6439"];
  const trunkMat = flat("#5B3A24");
  function pine(scale: number, color: string) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.1, 0.42, 6)), trunkMat);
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

  // ---------- tent ----------
  const TENT = new THREE.Vector3(0.55, 0, -1.35);
  const tentMat = flat("#E9A23B", { emissive: "#FFB04A", emissiveIntensity: 0 });
  const doorMat = track(new THREE.MeshStandardMaterial({ color: "#C7522A", emissive: "#FF8A3D", emissiveIntensity: 0, side: THREE.DoubleSide }));
  const tentLight = new THREE.PointLight("#FFB45A", 0, 4.5, 1.8);
  {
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
    tentLight.position.set(0, 0.45, 0);
    g.add(tentLight);
    g.position.set(TENT.x, heightAt(TENT.x, TENT.z), TENT.z);
    g.rotation.y = Math.atan2(12 - TENT.x, 14 - TENT.z);
    island.add(g);
  }

  // ---------- campfire ----------
  const FIRE = new THREE.Vector3(1.35, 0, -0.35);
  FIRE.y = heightAt(FIRE.x, FIRE.z);
  const fireLight = new THREE.PointLight("#FF8A3D", DAY.fireIntensity, 7.5, 1.5);
  fireLight.position.set(FIRE.x, FIRE.y + 0.45, FIRE.z);
  island.add(fireLight);
  const flames: THREE.Mesh[] = [];
  {
    const g = new THREE.Group();
    g.position.copy(FIRE);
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
      const log = new THREE.Mesh(logGeo, trunkMat);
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
    island.add(g);
  }

  // sparks: rise, shrink and fade
  const SPARKS = 70;
  const sparkGeo = track(new THREE.BufferGeometry());
  const sPos = new Float32Array(SPARKS * 3), sLife = new Float32Array(SPARKS);
  const sVel: { up: number; sway: number; dur: number }[] = [];
  function respawnSpark(i: number, life = 0) {
    sPos[i * 3] = FIRE.x + (rnd() - 0.5) * 0.18;
    sPos[i * 3 + 1] = FIRE.y + 0.3;
    sPos[i * 3 + 2] = FIRE.z + (rnd() - 0.5) * 0.18;
    sLife[i] = life;
    sVel[i] = { up: 0.55 + rnd() * 0.6, sway: rnd() * 6.28, dur: 1.2 + rnd() * 1.4 };
  }
  for (let i = 0; i < SPARKS; i++) respawnSpark(i, rnd());
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
  sparkGeo.setAttribute("aLife", new THREE.BufferAttribute(sLife, 1));
  const sparkMat = track(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: 1 }, uGlow: { value: DAY.sparkGlow } },
    vertexShader: `attribute float aLife; varying float vLife; uniform float uScale;
      void main(){ vLife = aLife; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = max(1.0, (1.0 - aLife) * 0.07 * uScale / -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vLife; uniform float uGlow;
      void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
        vec3 col = mix(vec3(1.0, 0.88, 0.5), vec3(1.0, 0.38, 0.12), vLife);
        gl_FragColor = vec4(col, (1.0 - vLife) * (1.0 - d * 2.0) * uGlow); }`,
  }));
  island.add(new THREE.Points(sparkGeo, sparkMat));

  // waterfall droplets off the front rim
  const DROPS = 40;
  const dropGeo = track(new THREE.BufferGeometry());
  const dPos = new Float32Array(DROPS * 3), dSpd = new Float32Array(DROPS);
  const rimY = baseHeight(water.end.x, water.end.z) - CARVE_DEPTH * 0.62;
  function respawnDrop(i: number, y?: number) {
    dPos[i * 3] = water.end.x + (rnd() - 0.5) * 0.4;
    dPos[i * 3 + 1] = y ?? rimY;
    dPos[i * 3 + 2] = water.end.z + (rnd() - 0.5) * 0.4;
    dSpd[i] = 0.9 + rnd() * 1.2;
  }
  for (let i = 0; i < DROPS; i++) respawnDrop(i, rimY - rnd() * 3.5);
  dropGeo.setAttribute("position", new THREE.BufferAttribute(dPos, 3));
  island.add(new THREE.Points(dropGeo, track(new THREE.PointsMaterial({ color: "#CFE8FF", size: 0.07, transparent: true, opacity: 0.85, depthWrite: false }))));

  // rocks along the banks and a log seat
  for (let i = 0; i < 9; i++) {
    const t = 0.1 + rnd() * 0.8, p = streamCurve.getPointAt(t), tan = streamCurve.getTangentAt(t);
    const side = rnd() < 0.5 ? 1 : -1, off = 0.5 + rnd() * 0.25;
    const x = p.x - tan.z * side * off, z = p.z + tan.x * side * off;
    const r = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.1 + rnd() * 0.16, 0)), flat(rnd() < 0.5 ? "#8E8B86" : "#7A7671"));
    r.position.set(x, heightAt(x, z) + 0.04, z);
    r.rotation.set(rnd() * 3, rnd() * 3, 0);
    r.castShadow = true;
    island.add(r);
  }
  {
    const log = new THREE.Mesh(track(new THREE.CylinderGeometry(0.13, 0.13, 0.9, 7)), flat("#6B4429"));
    const x = FIRE.x + 0.75, z = FIRE.z - 0.55;
    log.position.set(x, heightAt(x, z) + 0.12, z);
    log.rotation.set(0, 0.6, Math.PI / 2);
    log.castShadow = true;
    island.add(log);
  }

  // pines on the outer ring, never in the stream, tent or fire
  {
    const spots: { x: number; z: number }[] = [];
    let tries = 0;
    while (spots.length < 11 && tries++ < 4000) {
      const a = rnd() * Math.PI * 2, f = 0.55 + rnd() * 0.33, R = radiusAt(a);
      const x = Math.cos(a) * R * f, z = Math.sin(a) * R * f;
      if (distToStream(x, z) < 0.95) continue;
      if (Math.hypot(x - TENT.x, z - TENT.z) < 1.9 || Math.hypot(x - FIRE.x, z - FIRE.z) < 1.7) continue;
      if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 1.05)) continue;
      spots.push({ x, z });
    }
    for (const s of spots) {
      const t = pine(0.75 + rnd() * 0.5, pineGreens[Math.floor(rnd() * pineGreens.length)]);
      t.position.set(s.x, heightAt(s.x, s.z) - 0.02, s.z);
      island.add(t);
    }
  }

  // ---------- sky backdrop: turns with the camera, so it stays behind the island ----------
  const backdrop = new THREE.Group();
  scene.add(backdrop);
  const cloudMat = track(new THREE.MeshStandardMaterial({ color: "#FFFFFF", flatShading: true, roughness: 1, transparent: true, opacity: 1 }));
  const clouds = new THREE.Group();
  backdrop.add(clouds);
  for (let i = 0; i < 5; i++) {
    const c = new THREE.Group();
    const n = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.5 + rnd() * 0.45, 0)), cloudMat);
      m.position.set(k * 0.6 - n * 0.3, rnd() * 0.25, (rnd() - 0.5) * 0.5);
      c.add(m);
    }
    // local frame: negative z is behind the island; positive x is screen right
    c.position.set(-6 + i * 5.5 + (rnd() - 0.5) * 2, -1 + rnd() * 3.5, -16 - rnd() * 8);
    c.scale.setScalar(0.8 + rnd() * 0.5);
    c.userData.drift = 0.15 + rnd() * 0.2;
    clouds.add(c);
  }

  function celestialBody(radius: number, color: string, emissive: string, emissiveIntensity: number, haloColor: string, haloOpacity: number) {
    const mat = track(new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity, flatShading: true, transparent: true }));
    const m = new THREE.Mesh(track(new THREE.IcosahedronGeometry(radius, 1)), mat);
    const haloMat = track(new THREE.MeshBasicMaterial({ color: haloColor, transparent: true, opacity: haloOpacity, depthWrite: false }));
    m.add(new THREE.Mesh(track(new THREE.SphereGeometry(radius * 1.7, 20, 14)), haloMat));
    backdrop.add(m);
    return { mesh: m, mat, haloMat, haloOpacity };
  }
  const sunDisc = celestialBody(2.0, "#FFD45E", "#FFC23D", 1.8, "#FFE08A", 0.16);
  const moonDisc = celestialBody(1.7, "#F4F1E4", "#D9D5C8", 1, "#AFC2FF", 0.05);
  let arc: Arc = sceneLayout(1200, 800).arc;
  function placeOnArc(body: ReturnType<typeof celestialBody>, theta: number) {
    const [x, y, z] = arcPoint(arc, theta);
    body.mesh.position.set(x, y, z);
    const vis = arcVisibility(theta);
    body.mat.opacity = vis;
    body.haloMat.opacity = vis * body.haloOpacity;
    body.mesh.visible = vis > 0.01;
  }

  const STARS = 1600;
  const starPos = new Float32Array(STARS * 3);
  for (let i = 0; i < STARS; i++) {
    const th = rnd() * Math.PI * 2, ph = Math.acos(1 - rnd() * 1.15), r = 120;
    starPos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)], i * 3);
  }
  const starGeo = track(new THREE.BufferGeometry());
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const starMat = track(new THREE.PointsMaterial({ color: "#FFFFFF", size: 0.55, transparent: true, opacity: 0, depthWrite: false }));
  scene.add(new THREE.Points(starGeo, starMat));

  // ---------- lights ----------
  const hemi = new THREE.HemisphereLight(DAY.hemiSky, DAY.hemiGround, DAY.hemiIntensity);
  scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(DAY.sunColor, DAY.sunIntensity);
  sunLight.castShadow = true;
  Object.assign(sunLight.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 50 });
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight);

  // ---------- day / night ----------
  const colors = {
    bg: [C(DAY.background), C(NIGHT.background)],
    hSky: [C(DAY.hemiSky), C(NIGHT.hemiSky)],
    hGround: [C(DAY.hemiGround), C(NIGHT.hemiGround)],
    sun: [C(DAY.sunColor), C(NIGHT.sunColor)],
  };
  const sunPos = [new THREE.Vector3(...DAY.sunPosition), new THREE.Vector3(...NIGHT.sunPosition)];
  const background = new THREE.Color();
  scene.background = background;
  let fireBase = DAY.fireIntensity;
  let modeK = options.night ? 1 : 0;
  let modeTarget = modeK;

  function applyMode(raw: number) {
    const k = smoothstep(raw);
    const L = (a: number, b: number) => mix(a, b, k);
    background.lerpColors(colors.bg[0], colors.bg[1], k);
    hemi.color.lerpColors(colors.hSky[0], colors.hSky[1], k);
    hemi.groundColor.lerpColors(colors.hGround[0], colors.hGround[1], k);
    hemi.intensity = L(DAY.hemiIntensity, NIGHT.hemiIntensity);
    sunLight.color.lerpColors(colors.sun[0], colors.sun[1], k);
    sunLight.intensity = L(DAY.sunIntensity, NIGHT.sunIntensity);
    sunLight.position.lerpVectors(sunPos[0], sunPos[1], k);
    fireBase = L(DAY.fireIntensity, NIGHT.fireIntensity);
    tentLight.intensity = L(DAY.tentLight, NIGHT.tentLight);
    tentMat.emissiveIntensity = L(DAY.tentEmissive, NIGHT.tentEmissive);
    doorMat.emissiveIntensity = L(DAY.doorEmissive, NIGHT.doorEmissive);
    starMat.opacity = L(DAY.starOpacity, NIGHT.starOpacity);
    cloudMat.opacity = L(DAY.cloudOpacity, NIGHT.cloudOpacity);
    clouds.visible = cloudMat.opacity > 0.01;
    waterMat.emissiveIntensity = L(DAY.waterEmissive, NIGHT.waterEmissive);
    waterMat.opacity = L(DAY.waterOpacity, NIGHT.waterOpacity);
    renderer.toneMappingExposure = L(DAY.exposure, NIGHT.exposure);
    sparkMat.uniforms.uGlow.value = L(DAY.sparkGlow, NIGHT.sparkGlow);
    placeOnArc(sunDisc, L(arc.sun.day, arc.sun.night));
    placeOnArc(moonDisc, L(arc.moon.day, arc.moon.night));
  }
  applyMode(modeK);

  // ---------- loop ----------
  const clock = new THREE.Clock(false);
  let t = 0;
  let raf = 0;
  let running = false;

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    t += dt;
    if (modeK !== modeTarget) {
      modeK = stepMode(modeK, modeTarget, dt);
      applyMode(modeK);
    }
    if (!options.reduceMotion) {
      island.position.y = Math.sin(t * 0.8) * 0.14;
      island.rotation.z = Math.sin(t * 0.5) * 0.012;
      for (const c of clouds.children) {
        c.position.x += (c.userData.drift as number) * dt;
        if (c.position.x > 20) c.position.x = -7;
      }
    }
    const n = Math.sin(t * 13) * 0.5 + Math.sin(t * 7.3 + 1) * 0.3 + Math.sin(t * 23 + 2) * 0.2;
    fireLight.intensity = fireBase * (0.86 + 0.14 * n);
    for (const f of flames) {
      const { h, phase } = f.userData as { h: number; phase: number };
      const s = 1 + 0.12 * Math.sin(t * 11 + phase) + 0.06 * Math.sin(t * 17 + phase);
      f.scale.set(1, s, 1);
      f.position.y = 0.12 + (h * s) / 2;
      f.rotation.y += dt * 1.5;
    }
    for (let i = 0; i < SPARKS; i++) {
      const v = sVel[i];
      sLife[i] += dt / v.dur;
      if (sLife[i] >= 1) { respawnSpark(i); continue; }
      sPos[i * 3 + 1] += v.up * dt;
      sPos[i * 3] += Math.sin(t * 2 + v.sway) * 0.12 * dt;
      sPos[i * 3 + 2] += Math.cos(t * 1.7 + v.sway) * 0.12 * dt;
    }
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.aLife.needsUpdate = true;
    for (let i = 0; i < DROPS; i++) {
      dPos[i * 3 + 1] -= dSpd[i] * dt;
      if (dPos[i * 3 + 1] < rimY - 3.6) respawnDrop(i);
    }
    dropGeo.attributes.position.needsUpdate = true;
    const wp = water.geo.attributes.position.array as Float32Array;
    for (let i = 0; i < water.baseY.length; i++) wp[i * 3 + 1] = water.baseY[i] + Math.sin(t * 2.2 + i * 0.35) * 0.006;
    water.geo.attributes.position.needsUpdate = true;

    controls.update();
    backdrop.rotation.y = controls.getAzimuthalAngle();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  return {
    setNight(night) {
      modeTarget = night ? 1 : 0;
      if (!running) { modeK = modeTarget; applyMode(modeK); renderer.render(scene, camera); }
    },
    resize(width, height) {
      if (width <= 0 || height <= 0) return;
      const layout = sceneLayout(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, layout.pixelRatioCap));
      renderer.setSize(width, height, false);
      if (sunLight.shadow.mapSize.x !== layout.shadowMapSize) {
        sunLight.shadow.mapSize.set(layout.shadowMapSize, layout.shadowMapSize);
        sunLight.shadow.map?.dispose();
        sunLight.shadow.map = null;
      }
      camera.aspect = width / height;
      camera.setViewOffset(width, height, layout.offsetX, layout.offsetY, width, height);
      camera.position.setLength(layout.distance);
      camera.updateProjectionMatrix();
      sparkMat.uniforms.uScale.value = height * renderer.getPixelRatio();
      arc = layout.arc;
      clouds.position.set(...layout.cloudOffset);
      applyMode(modeK);
      if (!running) renderer.render(scene, camera);
    },
    start() {
      if (running) return;
      running = true;
      clock.start();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      clock.stop();
      cancelAnimationFrame(raf);
    },
    dispose() {
      this.stop();
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    },
  };
}
