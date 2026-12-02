// Small nature props for the rendered illustrations only: the landing island
// doesn't use them, so they live here rather than in scene/builders.ts. They're
// built from the same primitives and greens as the island (flat-shaded, no
// textures). Values are from the approved mock; see the design doc's appendix.
import * as THREE from "three";
import { buildRock, type BuildContext } from "../../src/components/landing/scene/builders";

const BUSH_GREENS = ["#4E9A57", "#5FA463", "#55985A"];

function shadowy<T extends THREE.Object3D>(o: T): T {
  o.traverse((m) => {
    if ((m as THREE.Mesh).isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return o;
}

/** Four squashed icosahedrons in the island's greens. About 0.8 wide. */
export function bush(ctx: BuildContext, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const lumps: [number, number, number, number][] = [
    [0, 0.2, 0, 0.3],
    [0.26, 0.15, 0.08, 0.22],
    [-0.22, 0.13, 0.1, 0.19],
    [0.05, 0.14, 0.24, 0.17],
  ];
  lumps.forEach(([x, y, z, r], i) => {
    const color = new THREE.Color(BUSH_GREENS[i % 3]).offsetHSL(0, 0, (ctx.rnd() - 0.5) * 0.04);
    const m = new THREE.Mesh(ctx.track(new THREE.IcosahedronGeometry(r, 0)), ctx.flat(color));
    m.position.set(x, y, z);
    m.scale.y = 0.82;
    m.rotation.set(ctx.rnd() * 3, ctx.rnd() * 3, 0);
    g.add(m);
  });
  g.scale.setScalar(scale);
  return shadowy(g);
}

/** A tuft of four grass blades leaning outward. */
export function tuft(ctx: BuildContext, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const mat = ctx.flat("#5FA463");
  for (let i = 0; i < 4; i++) {
    const h = 0.16 + ctx.rnd() * 0.1;
    const blade = new THREE.Mesh(ctx.track(new THREE.ConeGeometry(0.028, h, 3)), mat);
    const a = (i / 4) * Math.PI * 2 + ctx.rnd();
    blade.position.set(Math.cos(a) * 0.04, h / 2, Math.sin(a) * 0.04);
    blade.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
    g.add(blade);
  }
  g.scale.setScalar(scale);
  return shadowy(g);
}

/** A tree stump with a pale cut top. 0.27 tall before scaling. */
export function stump(ctx: BuildContext, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const bark = new THREE.Mesh(ctx.track(new THREE.CylinderGeometry(0.17, 0.21, 0.26, 7)), ctx.trunkMat);
  bark.position.y = 0.13;
  g.add(bark);
  const top = new THREE.Mesh(ctx.track(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 7)), ctx.flat("#C9A27A"));
  top.position.y = 0.266;
  g.add(top);
  g.scale.setScalar(scale);
  return shadowy(g);
}

/** A log lying along x, 0.9 long, for sitting on. */
export function log(ctx: BuildContext): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.Mesh(ctx.track(new THREE.CylinderGeometry(0.13, 0.13, 0.9, 7)), ctx.flat("#6B4429"));
  m.rotation.z = Math.PI / 2;
  m.position.y = 0.12;
  g.add(m);
  return shadowy(g);
}

/** The landing scene's rock, scaled to `radius` and sat on the ground (lifted 0.55 × radius). */
export function rock(ctx: BuildContext, radius: number): THREE.Group {
  const r = buildRock(ctx);
  const own = (r.geometry as THREE.DodecahedronGeometry).parameters.radius;
  r.scale.setScalar(radius / own);
  r.receiveShadow = true;
  const g = new THREE.Group();
  r.position.y = radius * 0.55;
  g.add(r);
  return g;
}
