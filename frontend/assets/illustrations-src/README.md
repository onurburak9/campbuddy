# Illustration sources

Source models for the rendered illustrations in `public/illustrations/`.
Design: `docs/superpowers/specs/2026-12-01-low-poly-illustrations-design.md`.
Regenerate them with:

```bash
npm run render:illustrations            # everything, plus the review sheet
npm run render:illustrations -- login   # just the named ones, no sheet
```

The script (`scripts/render-illustrations.mjs`) bundles
`scripts/illustrations/entry.ts` with Vite and renders it in headless Chromium
(from `@playwright/test`). Each illustration is rendered twice from the landing
camera's angle: once lit for day and once for night, using the landing scene's
`params.ts`. Both are cropped to the same box, so nothing moves when the mode
changes. The files are named `<name>-<day|night>.webp` and `.png`, at 1x and
`@2x`. A full run clears the folder first and writes a review sheet to
`docs/design/illustrations-sheet.jpg`.

- **Scenes** (`scripts/illustrations/scenes.ts`): login, signup, reset, first,
  results, notfound, runs and tour. There's one per page, and the fox leads.
- **Singles**, for `/design`: each animal, plus tent, campfire, pines and bush.
- **Built in code:** the tent, campfire and pines come from the landing
  scene's builders (`src/components/landing/scene/builders.ts`), so they match
  the hero island. The bush, grass tuft, stump, log and rocks are small props in
  `scripts/illustrations/props.ts`, made from the same primitives and greens.
- **`gobkit/animal-pack-vol4/`:** Fox, Hare, Squirrel and Hedgehog from the
  **Gobkit Free Animal Pack Vol.4**.
- **`gobkit/farm-pack-vol3/`:** HighlandCow, HolsteinCow and Lamb from the
  **Gobkit Free Animal Pack Vol.3** (farm).

Both packs come from https://gobkit.com/freebies and are **CC0 1.0**: any use is
allowed and no attribution is required, though `/design` credits them anyway.
Each pack's README and LICENSE are kept beside its models. Each animal is posed
at a fixed moment of its `idle` clip and flat-shaded at one colour per face. Its
colours are toned toward the CampBuddy palette in
`scripts/illustrations/animals.ts`.

The list of names, sizes and labels lives in
`src/components/ui/illustrationSet.ts`. The renderer and the `<Illustration>`
component both read it. `Illustration.test.tsx` checks that every file exists,
that nothing else is shipped beside them, and that each 2x WebP fits within 60 KB.
