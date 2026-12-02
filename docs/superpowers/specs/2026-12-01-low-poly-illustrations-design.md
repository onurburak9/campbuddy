# Low-poly illustrations: one scene per page

Issue: [#115](https://github.com/onurburak9/campbuddy/issues/115). Builds on PR #146.

## Why

The landing page has a living low-poly island. The rest of the site has flat SVG
vignettes (a ridge with a tent, a first-camp sketch) or plain grey lines of text
where something is empty. #115 asks for illustrations that match the hero, made
from the Gobkit low-poly packs, on the login pages, empty states, the tour and
`/design`.

What the owner said while we worked it out:

- **No download cost for everyone.** "I do not want every user to pay the
  download price for these." Live 3D outside the hero is out.
- **The fox is the main character, around the tents.** Other animals can join it.
- **Use rocks, pines and pine clusters.** The empty-pitch prop is out, and so are
  the Gobkit nature-kit trees and rocks. New low-poly nature pieces are fine if
  they're built the way the hero's are.
- **Turn the animals** so each scene has some life.
- **No goose.** Cows and other farm animals take its place. On sign up, the doe
  is replaced by the Holstein cow.
- The owner approved the mockup gallery: the cast, every scene, and where each
  one goes.

## Goals

- One composed scene per page, in the hero's look, with separate day and night
  renders.
- The fox leads. It's on log in, sign up, first visit, results and the tour.
- No extra JavaScript. The scenes are plain image files.
- Each scene's 2× WebP is 60 KB or less.

## Non-goals

- Live 3D anywhere but the landing hero. Live animals on the hero island are a
  possible follow-up, not part of this work.
- Motion of any kind: idle loops, sprite strips or flicker.
- Illustrations in alert emails.

## Anti-goals

This work fails, even if it runs, if:

- the scenes look like a different style from the hero: another camera angle,
  visible textures, outlines, or animals that clash with the palette;
- night is faked by filtering the day images in CSS;
- illustrations end up in lists, tables, the menu bar or next to the orange
  button's label, where they compete with the content;
- models or images ship that no page uses.

## Constraints

- **Images, not live 3D.** The owner's rule in `docs/design/README.md` says
  "Illustrations are images, not live 3D", and the owner asked again for no
  download cost for everyone.
- **Budget.** 60 KB or less per 2× WebP.
- **Credit.** Both Gobkit packs are CC0 and need no attribution. `/design`
  credits them anyway, as #115 asks.
- **Tests.** New behaviour gets tests, with external I/O mocked
  (`docs/agents/testing.md`).
- **Frontend rules (`CLAUDE.md`).**
  - Build UI from `components/ui/`.
  - Colours come only from the design tokens in `src/index.css`: no hex, no
    `dark:`.
  - The sky behind the auth pages and the tour header is the `--sky` token
    (`bg-sky` in Tailwind, `var(--sky)` in `styles/tour.css`). It already
    switches with the mode.
  - The empty states use the existing text tokens (`text-ink`, `text-soft`).
  - The renderer's light colours aren't UI colours. They live in the render
    script, beside `params.ts`.

## Approaches

**How to show them.**

| | A · Rendered images (picked) | B · Live 3D on app pages | C · A, plus live animals on the hero island |
|---|---|---|---|
| Extra JS | None | +140 KB gz (three.js and GLTFLoader) on any page that shows one | +13 KB gz (GLTFLoader). The hero already loads three.js |
| Per picture | 5–48 KB WebP per mode | ~20 KB gz GLB per animal | ~20 KB gz per animal |
| No WebGL, emails | Works everywhere | Needs the image as a fallback anyway | Hero already falls back |
| Motion | None | Idle loops, flicker, day/night cross-fade | Animals idle on the island |

Measured in Chromium: a minimal live bundle is 140 KB gz. The first frame comes
about 75 ms after the JS arrives at 4× CPU throttle. Each frame costs about
0.1 ms. The cost is the download, not the rendering. A only costs image bytes, and
it fits the rule in `docs/design/README.md` ("Illustrations are images, not live
3D"). C stays open as a later, separate change. A sprite-strip idle loop was also
tried: 64–97 KB per loop for a barely visible head bob. Rejected.

**How to compose them, within A.**

- *Separate subjects arranged with CSS*, as PR #146 does on the auth pages: one
  image each for the pines, tent, fire and fox, side by side. It's flexible, but
  the pieces can't overlap or cast shadows on each other, the fire can't light
  the fox at night, and every auth page shows the same row.
- *One composed scene per page (picked).* Each scene is staged and rendered
  whole: correct overlap, shared shadows, and the fire lighting the scene at
  night. Every page gets its own picture.

## Starting point: PR #146

Another session opened #146 ("Render the low-poly illustration set to images")
while this design was being mocked. It already has the pipeline this design
needs. This work builds on it and supersedes it. It ships as one PR for #115
that contains #146's commit. When that PR opens, #146 is closed in its favour,
with the owner's OK. Until then #146 shouldn't be merged: it ships the
CSS-dimmed night, the island on first visit, the goose and the doe, which this
design removes.

**Kept from #146**

- `npm run render:illustrations`: `scripts/render-illustrations.mjs` bundles
  `scripts/illustrations/entry.ts` with Vite and renders it in headless Chromium
  from `@playwright/test` (SwiftShader). Nothing runs at app runtime.
- `src/components/landing/scene/builders.ts`: the hero's island, pine, tent,
  campfire and rock builders, moved out of `createScene.ts`. #146 checked by
  geometry hash that the hero still produces the same meshes. If this work
  touches `builders.ts`, redo that check.
- `<Illustration>` and `illustrationSet.ts` as the single list of names and
  sizes, which both the renderer and the component read. Each image also ships
  as WebP plus a PNG fallback, at 1× and 2×.
- `frontend/assets/illustrations-src/` for the source models, with each pack's
  README and LICENSE.
- The flat tent and fire removed from `ridge.svg`, and `first-camp.svg` deleted.
- An illustrations section on `/design` with the credit.

**Changed or added on top**

- What gets rendered: per-page scenes instead of single subjects.
- How they're rendered: the hero's camera, flat colour per face, ground shadows,
  and real night renders. See "Look".
- The cast: farm animals added; goose and doe dropped.
- Where they go: the auth pages get one scene each, the first visit gets the fox
  scene instead of the island, and the app's empty states and the tour are new.

## Look

These come from the approved mockups.

- **Camera.** The hero camera's direction, from (12, 8.5, 14) toward the subject,
  with FOV 32. It's framed on the scene's bounding sphere with a 1.02 margin.
  This replaces #146's three-quarter camera (FOV 22), so the scenes sit at the
  same angle as the island.
- **Tone.** ACES filmic tone mapping. Exposure, hemisphere light and sun come
  from `params.ts` `DAY` or `NIGHT`. Sun position is relative to the scene
  centre.
- **Shading.** Flat shading, with no textures in the output. The Gobkit models
  paint with a gradient atlas. Each face is flattened to one colour by sampling
  the atlas at the face's centroid UV, then pulled toward the palette:
  - saturation × 0.8;
  - hues near crimson (s > 0.35, h < 0.04 or > 0.96) move to h = 0.03 (rust).

  This replaces #146's tint, which multiplies the texture by one colour and keeps
  the gradient.
- **Shadows.** PCF soft shadows, 2048 map. A shadow-only ground plane sits under
  the scene: opacity 0.20 by day, 0.22 at night.
- **Night.** The hero's exact night lights turn anything on a plain background
  black, so every night render adds three lights. Positions are relative to the
  bounding-sphere centre `c`; `dir` is the normalised camera direction:
  - a moonlit hemisphere fill: sky `#3A4C85`, ground `#0B1024`, intensity 0.7;
  - a moon directional light, `#B8C6FF` at 0.9, at `c + 10·dir + (−6, 4, 0)`,
    aimed at `c`;
  - a warm point light, `#FF9E4A` at 0.9, distance 0, decay 1.2, at
    `c + (1.8, 0.1, 1.4)`.

  The tent glow and the campfire light use the hero's `NIGHT` values. The tent
  adds its point light only at night.
- **Light and shadow rig.** The sun sits at `c + sunPosition` (from `DAY` or
  `NIGHT`), aimed at `c`. Its orthographic shadow camera spans ±1.6 × the
  sphere's radius. The shadow plane sits at the bottom of the scene's bounding
  box. Rocks are lifted 0.55 × their radius, so they sit on the ground rather
  than in it.
- **Framing.** Day and night of a scene share one camera and one crop: the union
  of both renders' drawn pixels, plus a small margin. Nothing moves or rescales
  when the mode changes.
- **Animals.** Each is posed at a fixed frame of its `idle` clip (24 fps; the
  mock used frame 8, and 12–14 for the hare). Its height is set in scene units,
  and it's turned to face something. At this size, walk and attack frames look
  almost the same as idle, so the turn does the work.
- **New props.** Bush, grass tuft and stump. They're built from the same
  primitives and greens as the island, in an illustration-only module, because
  the hero doesn't use them. The log seat lives there too. See the appendix.

## Cast and scenes

| Scene | Page | Who | Around them |
|---|---|---|---|
| `login` | Log in | Fox, turned to the fire | Tent, campfire, two pines, rocks, a grass tuft |
| `signup` | Sign up (register) | Fox and Holstein cow, facing each other | Two pines, rocks |
| `reset` | Forgot password and reset password | Hedgehog by the rocks | Rocks, a pine, a grass tuft |
| `first` | First visit and no scan open (`FirstScanPrompt`) | Fox by the tent, hare by a bush, looking at the fox | Tent, two pines, bush, a rock, a grass tuft |
| `results` | Results tab, no results yet | Fox and Highland cow, either side of the fire | Campfire, log, two pines |
| `notfound` | Scan not found | Hare, looking into the woods | Pine cluster, rocks, bush, a grass tuft |
| `runs` | Run history, no runs in range | Squirrel on a stump | Stump, log, pine, bush, rock, a grass tuft |
| `tour` | Tour, new welcome step | Fox and lamb | Tent, a pine, a grass tuft |

Positions, turns and sizes are in the appendix.

**Models shipped** in `assets/illustrations-src/gobkit/`, one folder per pack.
Both packs name their atlas `Texture001.png`.

- `animal-pack-vol4/`: Fox, Hare, Squirrel, Hedgehog. Hedgehog is new here.
  #146's Doe and Goose are removed.
- `farm-pack-vol3/`: HighlandCow, HolsteinCow, Lamb.

Each folder keeps its pack's README.txt and LICENSE.txt (both CC0 1.0).

**Single images for `/design`.** The page shows the eight scenes, then a strip of
the cast and props: fox, hare, squirrel, hedgehog, Highland cow, Holstein cow,
lamb, tent, campfire, pines and bush. Each is its own small render, day and
night. #146's island, bird, birds, rocks, doe and goose images are dropped,
because no page uses them.

## Where they go

Every illustration is decorative: `alt=""`, hidden from assistive tech. The
words beside it carry the meaning. Each one swaps to its night render when
`useMode()` says night.

- **Auth pages (`AuthLayout`).** The layout stays as shipped: sky, sun or moon,
  ridge, centred frosted card. #146's `Camp` row and its night CSS filter are
  replaced by one scene on the near ridge, right of the card. In the mock it's
  about 230 px wide, at `left: calc(50% + 150px)`, `bottom: 34px`. On phones it
  sits at `right: 4%`, smaller. `AuthLayout` takes the scene from its page:
  login, sign up, or reset for both password pages. It loads eagerly.
- **First visit (`FirstScanPrompt`).** `first` replaces #146's island, at today's
  size (240 px on phones, 300 px from `md`). The slot gets taller. It's eager, as
  #146 has it. This covers `WelcomePanel` and the phone `EmptyState`, which both
  use `FirstScanPrompt`.
- **Results, no results yet (`ResultsTab`, when the scan has no results at all).**
  The grey line becomes a centred empty state:
  - `results`, about 240 px wide;
  - heading "Nothing open yet.";
  - line "We check every few minutes and tell you the moment a site opens.";
  - no chip. The mock had "Edit dates", but Settings can't edit dates yet, so it
    was dropped (builder's call).

  An empty list caused by filters keeps its current text.
- **Scan not found (`ScanNotFound`).** Shown for a deleted scan (404) and a bad
  link:
  - `notfound`, about 250 px;
  - heading "This scan wandered off.";
  - line "It may have been deleted, or the link is off.";
  - the back link stays.

  `ScanDetailPanel` stops passing "Scan not found" on a 404, so a deleted scan
  gets this. For any other load error it keeps "Couldn't load this scan", gets no
  picture, and gets a line that fits an error, such as "Something went wrong
  loading it. Try again in a moment." (`DashboardLayout` passes no message for a
  non-numeric ID, so it gets the hare.)
- **Run history, no runs (`RunHistoryTab`).** The grey line becomes `runs`,
  about 220 px, whenever the list comes back empty. The copy depends on the
  filters, which the tab already knows, so no extra request is needed:
  - **Nothing filtered** ("All time", "Found sites only" off), which means the
    scan hasn't run yet: heading "No runs yet." Line "Every check shows up here
    once it runs."
  - **Filtered** (a shorter range, or "Found sites only" on): heading "No runs in
    this range." Line "Pick a wider range, or turn off Found sites only." A
    "Show all runs" chip sets "All time" and turns the toggle off.

  This replaces the mock's "Last 30 days" chip. The tab opens on "All time", so
  that chip would have narrowed the list.
- **Tour.** A new first step in the welcome tour (`lib/tour.ts`). It has no
  element, so the card is centred, and `tour` sits as a header across the top of
  the card on the `--sky` token. It's about 212 px wide, in a 150 px band. Title
  "Welcome to camp." Line "Three quick stops and you'll know your way around."
  (match the number to the steps that follow). The remaining steps stay text-only.
- **`/design`.** The illustrations section shows the eight scenes and the strip,
  following the mode. Rules:
  - one illustration per screen, for an empty, first-run or sign-in moment;
  - decorative `alt=""`;
  - never in lists, tables, the menu bar or by the orange button;
  - never tinted, flipped or cropped in CSS, because day and night are separate
    renders.

  The credit names both packs: Gobkit Free Animal Pack Vol. 4 and Free Animal
  Pack Vol. 3 (farm), CC0, with a link to gobkit.com/freebies.

## Pipeline changes

- **`illustrationSet.ts`.** Each entry gets a day and a night file set:
  `<name>-day.webp`, `<name>-day@2x.webp`, the same for PNG, and the same for
  `-night`. Its 1× box is the largest size it's shown at, and the @2x file is
  twice that. A `kind` (`scene` or `single`) lets `/design` group them. Rename
  `GOBKIT_CREDIT` to cover both packs.
- **`<Illustration>`.** Picks the day or night files from `useMode()`. Everything
  else stays as #146 has it: `<picture>` with WebP and PNG, explicit width and
  height, lazy by default, decorative unless given `alt`.
- **`scripts/illustrations/`.**
  - The renderer moves to the look above: hero camera, face flattening, shadow
    plane, night rig, and a shared day/night crop.
  - Scene recipes come from the appendix.
  - Props go in a sibling module.
  - The review sheet `docs/design/illustrations-sheet.jpg` shows day and night.
    It is a JPEG so it stays small (about 230 KB).
- **Budget check.** A test fails if any listed file is missing or any `@2x.webp`
  is over 60 KB.

## Testing

- **Unit.**
  - `Illustration`: picks day or night by mode; srcset, size and aspect;
    decorative versus labelled; lazy versus eager.
  - Every listed name has all its files, within budget.
- **Pages.**
  - Each auth page shows its scene.
  - Results: the scene and copy show only when the scan has no results. A list
    that filters down to nothing keeps today's text.
  - Run history: unfiltered and filtered empty lists each show the scene with
    their own copy, and "Show all runs" clears both filters.
  - Scan not found: a 404 and a bad ID show the hare and the new copy. Another
    load error shows "Couldn't load this scan" and no picture. Update
    `ScanDetailPanel.test.tsx` to match.
  - Tour: the welcome tour's first step has no element and carries the header
    image. Update `tour.test.ts`'s step lists and pip count for the extra step.
  - `/design` lists every scene and both credits.
- **E2E.** The auth, design, mode, app-shell and scan-deep-links specs pass.
  `scan-deep-links` checks for "Scan not found" and needs the new heading.
  Switching mode swaps the auth scene's file.
- **Hero parity.** If `builders.ts` changes, the hero builds the same meshes.
- **Looking.** Look at every render, day and night, plus screenshots of each page
  on desktop and phone in both modes.

## Calls made in this doc

The owner hasn't ruled on these. Each is a call made here and can be changed.

- Build on #146 and supersede it, rather than start over.
- Drop #146's island, bird, birds, rocks, doe and goose images, and the Doe and
  Goose models, since no page uses them.
- The page copy above. Most of it is from the mockups. The run-history copy by
  filter state, the "Show all runs" chip and the load-error line are new here.
  The mock's copy didn't fit the tab's "All time" default or the error case.
- A deleted scan gets the hare and the new heading. A server error gets no
  picture.
- New props live with the illustration scripts, not in the hero's `builders.ts`.
- One folder per Gobkit pack.
- Day and night share one crop.
- PNG fallbacks stay, as in #146.

## Left to the builder

- Exact 1× box sizes and CSS placement per slot. The sizes above are the mock's.
- Whether the three app empty states share a small component.
- What the results tab's "Edit dates" chip opens, or whether it ships at all if
  wiring it isn't simple.
- Whether the auth scene shows during `AuthLayout`'s loading state.
- Whether the mode swap cross-fades or swaps at once.
- Seeds, as long as the output is repeatable.

## Appendix: scene recipes (from the approved mock)

Placement is in screen terms, so the recipes read the way the picture does:

```ts
// sx: along screen-right. d: toward the camera. Ground plane is y = 0.
const RIGHT = new Vector3(14, 0, -12).normalize();
const TOWARD = new Vector3(12, 0, 14).normalize();
const P = (sx: number, d: number) => [RIGHT.x * sx + TOWARD.x * d, RIGHT.z * sx + TOWARD.z * d];
// rotation.y for a model that faces +Z: 0 = looks at the viewer, +90 = screen right, -90 = screen left, 180 = away.
const face = (deg: number) => Math.atan2(12, 14) + (deg * Math.PI) / 180;
```

`animal(name, h)` means the model scaled so its height is `h`, posed at idle
frame 8 unless noted. `pine(s, c)` is the hero pine at scale `s` in
`PINE_GREENS[c]`. `rock(r)` is a dodecahedron rock of radius `r`. Tent and
campfire are the hero's.

| Scene | Placements |
|---|---|
| `login` | tent P(−0.85, −0.45) face(−25) · campfire P(0.35, 0.75) · Fox 1.15 P(1.3, 0.45) face(−70) · pine(1.15, 0) P(0.85, −1.7) · pine(0.8, 2) P(1.85, −1.25) · rock(0.22) P(−2.0, 0.55) · rock(0.13) P(−1.65, 0.85) · tuft P(1.0, 1.15) |
| `signup` | Fox 1.1 P(−0.75, 0.45) face(55) · HolsteinCow 1.25 P(0.85, 0) face(−60) · pine(1.2, 0) P(1.45, −1.35) · pine(0.8, 2) P(0.45, −1.75) · rock(0.26) P(−1.75, −0.35) · rock(0.14) P(−1.4, 0.1) |
| `reset` | Hedgehog 0.85 P(−0.2, 0.35) face(−35) · rock(0.42) P(0.95, −0.25) · rock(0.22) P(1.45, 0.3) · rock(0.14) P(0.55, 0.45) · pine(1.05, 0) P(−1.05, −1.05) · tuft P(−0.85, 0.7) |
| `first` | tent P(−0.75, −0.25) face(−20) · Fox 1.2 P(0.75, 0.45) face(−30) · pine(0.95, 0) P(1.35, −0.75) · pine(0.7, 2) P(1.95, −0.35) · bush 0.95 P(2.55, −0.05) · Hare 0.9 (frame 14) P(2.15, 0.6) face(−75) · rock(0.16) P(−1.9, 0.6) · tuft P(1.45, 0.95) |
| `results` | campfire P(0, 0.55) · Fox 1.15 P(−1.0, 0.8) face(60) · HighlandCow 1.3 P(1.15, −0.2) face(−55) · log P(0.1, −0.6) face(8) · pine(1.15, 0) P(−0.55, −1.7) · pine(0.8, 2) P(−1.6, −1.2) |
| `notfound` | Hare 1.25 (frame 14) P(−0.1, 0.45) face(150) · rock(0.36) P(0.95, 0.15) · rock(0.2) P(1.45, 0.55) · rock(0.13) P(−1.25, 0.8) · pine(1.2, 0) P(−1.15, −1.0) · pine(0.85, 2) P(−0.3, −1.55) · pine(0.65, 1) P(−1.85, −0.5) · bush 0.7 P(0.45, −0.75) · tuft P(0.45, 0.95) |
| `runs` | stump ×1.45 P(0, 0.2) · Squirrel 0.72 P(−0.04, 0.12) face(−35), raised to y 0.385 (sits on the stump) · log P(−0.75, 0.62) face(−12) · pine(1.1, 0) P(0.95, −0.95) · bush 0.7 P(1.35, 0.15) · rock(0.16) P(−1.6, 1.0) · tuft P(0.55, 0.85) |
| `tour` | tent P(−0.8, −0.3) face(−20) · Fox 1.15 P(0.55, 0.5) face(−15) · Lamb 0.9 P(1.8, 0.2) face(−70) · tuft P(1.05, 1.0) · pine(0.9, 0) P(1.2, −1.4) |

Single images use the same look, each subject alone, with `rotation.y = 0.15`
rad (about face(−32)). Every single image uses the same turn.

**Props**, all flat-shaded `MeshStandardMaterial` (roughness 0.9), casting and
receiving shadows:

- **Bush:** four icosahedrons (detail 0). Radius and position (x, y, z):
  - 0.30 at (0, 0.2, 0);
  - 0.22 at (0.26, 0.15, 0.08);
  - 0.19 at (−0.22, 0.13, 0.1);
  - 0.17 at (0.05, 0.14, 0.24).

  Each has y-scale 0.82 and a random rotation. Colours cycle through `#4E9A57`,
  `#5FA463` and `#55985A`, with lightness jittered ±0.02.
- **Grass tuft:** four 3-sided cones in `#5FA463`. Each is radius 0.028 and
  0.16–0.26 tall, spread 0.04 out from the centre and leaning 0.35 rad outward.
- **Stump:** a 7-sided cylinder in `#5B3A24`, radius 0.17 at the top and 0.21 at
  the bottom, 0.26 tall. A cut top in `#C9A27A`: a 0.15 radius disc, 0.012 thick.
- **Log:** a 7-sided cylinder in `#6B4429`, radius 0.13 and length 0.9, lying
  along x at y 0.12.

**Reference code.** The throwaway renderer behind the approved mockups is in
`assets/2026-12-01-low-poly-illustrations/`:

- `mock-render.html`: scene recipes, camera, lights and crop. Recipes start at
  the `case "s-…"` lines.
- `mock-builders.js`: hero builder ports, props, face flattening and palette
  pull.

It isn't product code, and it still carries cases this design dropped, such as
the empty pitch, the goose and the island. When a number in this doc and the
code disagree, the doc wins.
