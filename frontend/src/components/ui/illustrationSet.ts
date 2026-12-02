// The rendered low-poly illustrations. Each has a day and a night render in
// public/illustrations/: <name>-<mode>.webp and .png at 1×, and @2x of each.
// Regenerate them with `npm run render:illustrations` after changing a scene or
// a model. The render script reads this list, so it is the single source of
// names and sizes. Design: docs/superpowers/specs/2026-12-01-low-poly-illustrations-design.md

export type IllustrationMode = "day" | "night";
export const ILLUSTRATION_MODES: readonly IllustrationMode[] = ["day", "night"];

export interface IllustrationSpec {
  name: string;
  /** The box at 1× in CSS pixels: the largest size it's shown at. The @2x files are twice this. */
  width: number;
  height: number;
  /** What it shows, for /design and for non-decorative use. */
  label: string;
  /** A composed scene for one page, or a single subject shown on /design. */
  kind: "scene" | "single";
}

export const ILLUSTRATIONS = [
  // Scenes, one per page.
  { name: "login", width: 240, height: 207, label: "The fox by the fire, beside a tent", kind: "scene" },
  { name: "signup", width: 240, height: 238, label: "The fox and a Holstein cow, face to face", kind: "scene" },
  { name: "reset", width: 240, height: 233, label: "A hedgehog by the rocks", kind: "scene" },
  { name: "first", width: 300, height: 194, label: "The fox by the tent, a hare by a bush", kind: "scene" },
  { name: "results", width: 240, height: 266, label: "The fox and a Highland cow either side of the fire", kind: "scene" },
  { name: "notfound", width: 250, height: 240, label: "A hare looking into the woods", kind: "scene" },
  { name: "runs", width: 220, height: 201, label: "A squirrel on a stump", kind: "scene" },
  { name: "tour", width: 208, height: 150, label: "The fox and a lamb by the tent", kind: "scene" },
  // Single subjects, for /design.
  { name: "fox", width: 82, height: 120, label: "Fox", kind: "single" },
  { name: "hare", width: 66, height: 120, label: "Hare", kind: "single" },
  { name: "squirrel", width: 82, height: 120, label: "Squirrel", kind: "single" },
  { name: "hedgehog", width: 90, height: 120, label: "Hedgehog", kind: "single" },
  { name: "highland-cow", width: 86, height: 120, label: "Highland cow", kind: "single" },
  { name: "holstein-cow", width: 92, height: 120, label: "Holstein cow", kind: "single" },
  { name: "lamb", width: 100, height: 120, label: "Lamb", kind: "single" },
  { name: "tent", width: 123, height: 120, label: "Tent", kind: "single" },
  { name: "campfire", width: 81, height: 120, label: "Campfire", kind: "single" },
  { name: "pines", width: 67, height: 120, label: "Pines", kind: "single" },
  { name: "bush", width: 131, height: 120, label: "Bush and grass", kind: "single" },
] as const satisfies readonly IllustrationSpec[];

export type IllustrationName = (typeof ILLUSTRATIONS)[number]["name"];

export function illustrationSpec(name: IllustrationName): IllustrationSpec {
  return ILLUSTRATIONS.find((i) => i.name === name)!;
}

export const ILLUSTRATION_DIR = "/illustrations";

/** The file name of one render, e.g. `login-night@2x.webp`. */
export function illustrationFile(name: string, mode: IllustrationMode, scale: 1 | 2, ext: "webp" | "png"): string {
  return `${name}-${mode}${scale === 2 ? "@2x" : ""}.${ext}`;
}

export const GOBKIT_CREDIT = {
  text: "Animals from the Gobkit Free Animal Pack Vol.4 and Free Animal Pack Vol.3 (farm), both CC0.",
  url: "https://gobkit.com/freebies",
};
