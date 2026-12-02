// Gobkit animals (CC0), flattened into the CampBuddy look: the packs paint with
// a gradient atlas, so each face takes one colour, sampled at its centroid UV
// and pulled toward the palette. No texture is left in the render.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export const ANIMAL_PACKS = {
  Fox: "animal-pack-vol4",
  Hare: "animal-pack-vol4",
  Squirrel: "animal-pack-vol4",
  Hedgehog: "animal-pack-vol4",
  HighlandCow: "farm-pack-vol3",
  HolsteinCow: "farm-pack-vol3",
  Lamb: "farm-pack-vol3",
} as const;
export type AnimalName = keyof typeof ANIMAL_PACKS;

const loader = new GLTFLoader();
const pixelCache = new Map<unknown, { w: number; h: number; d: Uint8ClampedArray }>();

function texturePixels(tex: THREE.Texture) {
  const image = tex.image as CanvasImageSource & { width: number; height: number };
  let px = pixelCache.get(image);
  if (!px) {
    const c = document.createElement("canvas");
    c.width = image.width;
    c.height = image.height;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(image, 0, 0);
    px = { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data };
    pixelCache.set(image, px);
  }
  return px;
}

/** Softer saturation; hot crimsons lean toward the campfire's rust. */
export function paletteTint(c: THREE.Color, sat = 0.8) {
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  let h = hsl.h;
  if (hsl.s > 0.35 && (h < 0.04 || h > 0.96)) h = 0.03;
  c.setHSL(h, hsl.s * sat, hsl.l);
}

function flatten(mesh: THREE.Mesh) {
  const material = mesh.material as THREE.MeshStandardMaterial;
  const map = material.map;
  if (!map) throw new Error(`${mesh.name}: no texture to flatten`);
  const px = texturePixels(map);
  const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const uv = geo.attributes.uv;
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < count; i += 3) {
    const u = (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3;
    const v = (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3;
    const x = Math.min(px.w - 1, Math.max(0, Math.floor(u * px.w)));
    const y = Math.min(px.h - 1, Math.max(0, Math.floor((map.flipY ? 1 - v : v) * px.h)));
    const k = (y * px.w + x) * 4;
    c.setRGB(px.d[k] / 255, px.d[k + 1] / 255, px.d[k + 2] / 255, THREE.SRGBColorSpace);
    paletteTint(c);
    for (let j = 0; j < 3; j++) colors.set([c.r, c.g, c.b], (i + j) * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.deleteAttribute("uv");
  mesh.geometry = geo;
  mesh.material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
}

/**
 * One animal, posed at `frame` (24 fps) of its idle clip, standing on y = 0,
 * centred on x and z and scaled so it is `height` tall. Rigs face +z.
 */
export async function animal(name: AnimalName, height: number, frame = 8): Promise<THREE.Group> {
  const buf = await (await fetch(`/gobkit/${ANIMAL_PACKS[name]}/${name}.glb`)).arrayBuffer();
  const gltf = await loader.parseAsync(buf, `/gobkit/${ANIMAL_PACKS[name]}/`);
  const root = gltf.scene;
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });
  meshes.forEach(flatten);
  const clip = THREE.AnimationClip.findByName(gltf.animations, "idle");
  if (!clip) throw new Error(`${name}: no idle clip`);
  const mixer = new THREE.AnimationMixer(root);
  mixer.clipAction(clip).play();
  mixer.setTime(frame / 24);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root, true);
  const size = box.getSize(new THREE.Vector3());
  root.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  const holder = new THREE.Group();
  holder.add(root);
  holder.scale.setScalar(height / size.y);
  return holder;
}
