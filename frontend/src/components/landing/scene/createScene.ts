import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { DAY, NIGHT, mix, smoothstep, stepMode } from "./params";
import { CARVE_DEPTH, baseHeight, distToStream, heightAt, mulberry32, radiusAt, streamCurve } from "./geometry";
import {
  PINE_GREENS, buildCampfire, buildIslandLip, buildIslandTop, buildIslandUnderside, buildPine, buildRock,
  buildStream, buildTent, createBuildContext,
} from "./builders";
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

  // Builders draw from rnd in a fixed order; keep these calls in this order
  // or the island changes (builders.ts).
  const ctx = createBuildContext(rnd, track);
  const flat = ctx.flat;

  const island = new THREE.Group();
  scene.add(island);
  island.add(buildIslandTop(ctx));
  island.add(buildIslandLip(ctx));
  island.add(buildIslandUnderside(ctx));

  // ---------- stream ----------
  const water = buildStream(ctx);
  const waterMat = water.mat;
  island.add(water.mesh);

  // ---------- pines ----------
  const pineGreens = PINE_GREENS;
  const pine = (scale: number, color: string) => buildPine(ctx, scale, color);

  // ---------- tent ----------
  const TENT = new THREE.Vector3(0.55, 0, -1.35);
  const { group: tentGroup, tentMat, doorMat, light: tentLight } = buildTent(ctx);
  tentGroup.position.set(TENT.x, heightAt(TENT.x, TENT.z), TENT.z);
  tentGroup.rotation.y = Math.atan2(12 - TENT.x, 14 - TENT.z);
  island.add(tentGroup);

  // ---------- campfire ----------
  const FIRE = new THREE.Vector3(1.35, 0, -0.35);
  FIRE.y = heightAt(FIRE.x, FIRE.z);
  const fireLight = new THREE.PointLight("#FF8A3D", DAY.fireIntensity, 7.5, 1.5);
  fireLight.position.set(FIRE.x, FIRE.y + 0.45, FIRE.z);
  island.add(fireLight);
  const { group: fireGroup, flames } = buildCampfire(ctx);
  fireGroup.position.copy(FIRE);
  island.add(fireGroup);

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
    const r = buildRock(ctx);
    r.position.set(x, heightAt(x, z) + 0.04, z);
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
