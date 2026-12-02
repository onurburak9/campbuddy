# Illustration sources

Source models for the rendered illustrations in `public/illustrations/`.
Regenerate them with:

```bash
npm run render:illustrations
```

The script (`scripts/render-illustrations.mjs`) bundles
`scripts/illustrations/entry.ts` with Vite and renders it in headless Chromium
(from `@playwright/test`). It writes transparent PNG and WebP at 1x and 2x,
plus a review sheet at `docs/design/illustrations-sheet.png`.

- **Built in code:** island, tent, campfire, pine, pines, rocks, bird, birds.
  They use the landing scene's builders
  (`src/components/landing/scene/builders.ts`), so they match the hero island.
- **`gobkit/`:** Fox, Hare, Squirrel, Doe and Goose from the **Gobkit Free
  Animal Pack Vol.4** (https://gobkit.com/freebies). They're **CC0 1.0**: any
  use, no attribution required. The pack's README and LICENSE are kept
  alongside. Each animal is posed at a fixed moment of its `idle` clip,
  flat-shaded and tinted toward the CampBuddy palette in `entry.ts`.

The list of names and sizes lives in `src/components/ui/illustrationSet.ts`,
which both the renderer and the `<Illustration>` component read.
