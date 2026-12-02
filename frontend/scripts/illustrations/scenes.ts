// The illustrations, staged. Recipes are from the approved mock (design doc
// appendix). Placement is in screen terms: P(sx, d) puts a thing sx along
// screen-right and d toward the camera, on the ground; face(deg) turns a model
// that faces +z: 0 looks at the viewer, +90 to screen right, -90 to screen left.
import * as THREE from "three";
import type { ModeParams } from "../../src/components/landing/scene/params";
import { PINE_GREENS, buildCampfire, buildPine, buildTent, type BuildContext } from "../../src/components/landing/scene/builders";
import { animal, type AnimalName } from "./animals";
import { bush, log, rock, stump, tuft } from "./props";

/** The landing camera looks from here toward the island. */
export const CAMERA_DIR = new THREE.Vector3(12, 8.5, 14).normalize();

const RIGHT = new THREE.Vector3(14, 0, -12).normalize();
const TOWARD = new THREE.Vector3(12, 0, 14).normalize();
const FACING = Math.atan2(12, 14);
const P = (sx: number, d: number): [number, number] => [RIGHT.x * sx + TOWARD.x * d, RIGHT.z * sx + TOWARD.z * d];
const face = (deg: number) => FACING + (deg * Math.PI) / 180;

interface Kit {
  ctx: BuildContext;
  mode: ModeParams;
  g: THREE.Group;
}

function at(k: Kit, o: THREE.Object3D, [x, z]: [number, number], ry = 0) {
  o.position.x = x;
  o.position.z = z;
  o.rotation.y = ry;
  k.g.add(o);
  return o;
}

/** The landing tent, glowing at night as it does on the island. */
function tent(k: Kit) {
  const t = buildTent(k.ctx);
  t.tentMat.emissiveIntensity = k.mode.tentEmissive;
  t.doorMat.emissiveIntensity = k.mode.doorEmissive;
  t.light.intensity = k.mode.tentLight;
  t.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.material !== t.doorMat) m.castShadow = m.receiveShadow = true;
  });
  return t.group;
}

/** The landing campfire with its light: faint by day, the warm key at night. */
function campfire(k: Kit) {
  const { group } = buildCampfire(k.ctx);
  const light = new THREE.PointLight("#FF8A3D", k.mode.fireIntensity, 7.5, 1.5);
  light.position.y = 0.45;
  group.add(light);
  return group;
}

const pine = (k: Kit, scale: number, green: number) => buildPine(k.ctx, scale, PINE_GREENS[green]);
const beast = (name: AnimalName, height: number, frame?: number) => animal(name, height, frame);

type Recipe = (k: Kit) => Promise<void> | void;

export const SCENES: Record<string, Recipe> = {
  async login(k) {
    at(k, tent(k), P(-0.85, -0.45), face(-25));
    at(k, campfire(k), P(0.35, 0.75));
    at(k, await beast("Fox", 1.15), P(1.3, 0.45), face(-70));
    at(k, pine(k, 1.15, 0), P(0.85, -1.7));
    at(k, pine(k, 0.8, 2), P(1.85, -1.25));
    at(k, rock(k.ctx, 0.22), P(-2.0, 0.55));
    at(k, rock(k.ctx, 0.13), P(-1.65, 0.85));
    at(k, tuft(k.ctx), P(1.0, 1.15));
  },
  async signup(k) {
    at(k, await beast("Fox", 1.1), P(-0.75, 0.45), face(55));
    at(k, await beast("HolsteinCow", 1.25), P(0.85, 0), face(-60));
    at(k, pine(k, 1.2, 0), P(1.45, -1.35));
    at(k, pine(k, 0.8, 2), P(0.45, -1.75));
    at(k, rock(k.ctx, 0.26), P(-1.75, -0.35));
    at(k, rock(k.ctx, 0.14), P(-1.4, 0.1));
  },
  async reset(k) {
    at(k, await beast("Hedgehog", 0.85), P(-0.2, 0.35), face(-35));
    at(k, rock(k.ctx, 0.42), P(0.95, -0.25));
    at(k, rock(k.ctx, 0.22), P(1.45, 0.3));
    at(k, rock(k.ctx, 0.14), P(0.55, 0.45));
    at(k, pine(k, 1.05, 0), P(-1.05, -1.05));
    at(k, tuft(k.ctx), P(-0.85, 0.7));
  },
  async first(k) {
    at(k, tent(k), P(-0.75, -0.25), face(-20));
    at(k, await beast("Fox", 1.2), P(0.75, 0.45), face(-30));
    at(k, pine(k, 0.95, 0), P(1.35, -0.75));
    at(k, pine(k, 0.7, 2), P(1.95, -0.35));
    at(k, bush(k.ctx, 0.95), P(2.55, -0.05));
    at(k, await beast("Hare", 0.9, 14), P(2.15, 0.6), face(-75));
    at(k, rock(k.ctx, 0.16), P(-1.9, 0.6));
    at(k, tuft(k.ctx), P(1.45, 0.95));
  },
  async results(k) {
    at(k, campfire(k), P(0, 0.55));
    at(k, await beast("Fox", 1.15), P(-1.0, 0.8), face(60));
    at(k, await beast("HighlandCow", 1.3), P(1.15, -0.2), face(-55));
    at(k, log(k.ctx), P(0.1, -0.6), face(8));
    at(k, pine(k, 1.15, 0), P(-0.55, -1.7));
    at(k, pine(k, 0.8, 2), P(-1.6, -1.2));
  },
  async notfound(k) {
    at(k, await beast("Hare", 1.25, 14), P(-0.1, 0.45), face(150));
    at(k, rock(k.ctx, 0.36), P(0.95, 0.15));
    at(k, rock(k.ctx, 0.2), P(1.45, 0.55));
    at(k, rock(k.ctx, 0.13), P(-1.25, 0.8));
    at(k, pine(k, 1.2, 0), P(-1.15, -1.0));
    at(k, pine(k, 0.85, 2), P(-0.3, -1.55));
    at(k, pine(k, 0.65, 1), P(-1.85, -0.5));
    at(k, bush(k.ctx, 0.7), P(0.45, -0.75));
    at(k, tuft(k.ctx), P(0.45, 0.95));
  },
  async runs(k) {
    at(k, stump(k.ctx, 1.45), P(0, 0.2));
    at(k, await beast("Squirrel", 0.72), P(-0.04, 0.12), face(-35)).position.y = 0.385;
    at(k, log(k.ctx), P(-0.75, 0.62), face(-12));
    at(k, pine(k, 1.1, 0), P(0.95, -0.95));
    at(k, bush(k.ctx, 0.7), P(1.35, 0.15));
    at(k, rock(k.ctx, 0.16), P(-1.6, 1.0));
    at(k, tuft(k.ctx), P(0.55, 0.85));
  },
  async tour(k) {
    at(k, tent(k), P(-0.8, -0.3), face(-20));
    at(k, await beast("Fox", 1.15), P(0.55, 0.5), face(-15));
    at(k, await beast("Lamb", 0.9), P(1.8, 0.2), face(-70));
    at(k, tuft(k.ctx), P(1.05, 1.0));
    at(k, pine(k, 0.9, 0), P(1.2, -1.4));
  },

  // Single subjects for /design, each turned the same way.
  fox: async (k) => void at(k, await beast("Fox", 1), [0, 0], 0.15),
  hare: async (k) => void at(k, await beast("Hare", 1, 14), [0, 0], 0.15),
  squirrel: async (k) => void at(k, await beast("Squirrel", 1), [0, 0], 0.15),
  hedgehog: async (k) => void at(k, await beast("Hedgehog", 1), [0, 0], 0.15),
  "highland-cow": async (k) => void at(k, await beast("HighlandCow", 1), [0, 0], 0.15),
  "holstein-cow": async (k) => void at(k, await beast("HolsteinCow", 1), [0, 0], 0.15),
  lamb: async (k) => void at(k, await beast("Lamb", 1), [0, 0], 0.15),
  tent: (k) => void at(k, tent(k), [0, 0], face(-20)),
  campfire: (k) => void at(k, campfire(k), [0, 0]),
  pines(k) {
    at(k, pine(k, 1.15, 0), [-0.35, -0.3]);
    at(k, pine(k, 0.85, 2), [0.6, 0.1]);
    at(k, pine(k, 0.65, 1), [-0.05, 0.6]);
  },
  bush(k) {
    at(k, bush(k.ctx, 1), [0, 0]);
    at(k, tuft(k.ctx, 1.1), [0.55, 0.25]);
    at(k, tuft(k.ctx, 0.8), [-0.45, 0.35]);
  },
};

export async function buildScene(name: string, ctx: BuildContext, mode: ModeParams): Promise<THREE.Group> {
  const recipe = SCENES[name];
  if (!recipe) throw new Error(`no scene recipe for "${name}"`);
  const g = new THREE.Group();
  await recipe({ ctx, mode, g });
  return g;
}
