// The rendered low-poly illustrations. Images live in public/illustrations/
// as <name>.webp / <name>.png (1×) and <name>@2x.webp / <name>@2x.png.
// Regenerate them with `npm run render:illustrations` after changing a model;
// the render script reads this list, so it is the single source of names and sizes.

export interface IllustrationSpec {
  name: string;
  /** Size at 1× in CSS pixels. The @2x files are twice this. */
  width: number;
  height: number;
  /** What it shows, for the design page and for non-decorative use. */
  label: string;
  /** Where the model comes from. */
  source: "campbuddy" | "gobkit";
}

export const ILLUSTRATIONS = [
  { name: "island", width: 360, height: 260, label: "A small floating campsite", source: "campbuddy" },
  { name: "tent", width: 220, height: 160, label: "A tent", source: "campbuddy" },
  { name: "campfire", width: 160, height: 150, label: "A campfire", source: "campbuddy" },
  { name: "pine", width: 130, height: 200, label: "A pine tree", source: "campbuddy" },
  { name: "pines", width: 260, height: 200, label: "A stand of pines", source: "campbuddy" },
  { name: "rocks", width: 170, height: 110, label: "Rocks", source: "campbuddy" },
  { name: "bird", width: 160, height: 110, label: "A bird in flight", source: "campbuddy" },
  { name: "birds", width: 250, height: 150, label: "Birds in flight", source: "campbuddy" },
  { name: "fox", width: 210, height: 160, label: "A fox", source: "gobkit" },
  { name: "hare", width: 190, height: 160, label: "A hare", source: "gobkit" },
  { name: "squirrel", width: 170, height: 160, label: "A squirrel", source: "gobkit" },
  { name: "doe", width: 200, height: 200, label: "A doe", source: "gobkit" },
  { name: "goose", width: 200, height: 170, label: "A goose", source: "gobkit" },
] as const satisfies readonly IllustrationSpec[];

export type IllustrationName = (typeof ILLUSTRATIONS)[number]["name"];

export function illustrationSpec(name: IllustrationName): IllustrationSpec {
  return ILLUSTRATIONS.find((i) => i.name === name)!;
}

export const ILLUSTRATION_DIR = "/illustrations";

export const GOBKIT_CREDIT = {
  text: "Animals from the Gobkit Free Animal Pack Vol.4 (CC0).",
  url: "https://gobkit.com/freebies",
};
