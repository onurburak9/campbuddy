# Landing Page Redesign: "Get back outside" — Design

Supersedes the page structure and design language of
[2026-10-07-public-landing-page-design.md](2026-10-07-public-landing-page-design.md):
topographic backgrounds, merit badges, the live scan log and the fixed
palette are all retired. Its routing, domain, company and privacy-page
decisions still stand. The [design language](#design-language) below is the
reference for anything new on the public site.

## Intent

CampBuddy is built by an avid camper. Booking a campsite has become a chore:
refreshing Recreation.gov, missing cancellations, giving up on the spot you
wanted. That grind shouldn't kill anyone's motivation to get outside. The
technology should do the dull part quietly, so people spend less time on
screens and more time outdoors.

Today's landing page reads like a startup template: a stats strip, six
feature cards, an AI roadmap and an FAQ, about 970 words in all. It sells
features. The new page should sell **getting back outside**, with CampBuddy
as the friend who keeps watch so you don't have to. Fewer words, more
feeling.

## Product rules (the page is built around these)

1. **Less screen, more trail.** We do the watching and refreshing. You hear
   from us only when a site you want opens.
2. **We find it, you book it.** CampBuddy spots the opening and sends you
   the link; the booking is yours. This **describes how the product works
   today; it isn't a promise for all time.** The owner decided this on
   2026-12-01. Auto-hold exists but is admin-only (#85, #105), and if it ever
   reaches users this rule and the copy below change with it.
3. **Easy on the parks.** We check at a polite, steady pace and never hammer
   Recreation.gov. Sharing scans across users (#102) will make this
   stronger, but it isn't built yet, so the page must not claim it.
4. **Honest.** No dark patterns. We say plainly when something isn't working,
   for example when Recreation.gov is down.

"Free for campers" is deliberately **not** a stated rule or a line on the
page. The owner removed it.

## Design language

**The feel, in one line:** a quiet evening at camp, seen from a little
distance. Warm, calm and unhurried. CampBuddy is a friend keeping watch,
not a dashboard.

### Principles

1. **One living picture, then quiet.** The floating campsite is the only
   illustration on the page. Everything else is type on sky.
2. **Say it in one line.** Each block gets a headline and at most one
   sentence.
3. **Day and night are the page's two moods, not a dark-mode setting.**
   Every surface, color and paired line of copy has a day and a night
   version, and the toggle switches them all together.
4. **Low-poly, flat-shaded, built from primitives.** Any future art uses the
   same vocabulary (icons aside): faceted geometry, flat colors, no
   textures, no outlines, no photography, no stock illustration.
5. **Nature colors, one campfire accent.** Greens, earth and sky make up the
   world. Campfire orange is reserved for the one thing to do (the primary
   button) and for warmth at night.
6. **Slow motion.** Ambient and looping, never attention-seeking. Nothing
   bounces, and nothing slides in on scroll.

### Voice

- **Camper to camper:** second person, plain words, short sentences. Warm,
  a little wry.
- **Words from camping and keeping watch:** watch, keep watch, open, pack,
  book, camp. Never "seamless", "powerful", "AI-powered", "unlock", or stats
  used as decoration.
- **Paired copy splits by mode.** Day lines are about getting out ("Less
  refreshing. More campfires."). Night lines are about rest ("Close the
  tab. We'll keep watch."). New paired copy follows the same split.
- **Honest scope.** Say what we do and what you do ("You book it
  yourself"). Never imply holds, a speed advantage or guarantees.
- **No emoji, no exclamation marks.**
- **"Recreation.gov"** is capitalized in prose. It's lowercase only in the
  mono eyebrow, which is CampBuddy's "system" voice.

### Typography

| Role | Face | Spec |
|------|------|------|
| Headline | Bricolage Grotesque 780 | `clamp(40px, 5.4vw, 72px)` (40px on phones), line-height 0.98, tracking −0.035em |
| Body | Bricolage Grotesque 400 | 18px / 1.45 (15.5px on phones), `--soft` color, measure ≤ 400px |
| Eyebrow ("system" voice) | JetBrains Mono | 12px, uppercase, tracking 0.07em, `--soft` |
| Brand | Bricolage Grotesque 800 | 21px, tracking −0.02em, beside the stroked tent glyph |
| Buttons | Bricolage Grotesque 700 | 15px |

### Color

**Page tokens**, as CSS variables on the landing root, switched by mode:

| Token | Day | Night |
|-------|-----|-------|
| `--ink` | `#13301F` | `#F0EFED` |
| `--soft` | `rgba(19,48,31,.74)` | `rgba(240,239,237,.76)` |
| `--chip` (frosted surfaces) | `rgba(255,255,255,.6)` | `rgba(11,16,36,.55)` |
| `--chipline` (hairlines) | `rgba(19,48,31,.12)` | `rgba(240,239,237,.18)` |
| Sky / page background | `#BFE0F7` | `#0C1230` |
| List dot | `#4A8C61` | `#E0855F` |
| Toggle, active segment | `#13301F` fill, `#FAF9F6` text | `#F0EFED` fill, `#0B1024` text |
| Primary button | `#C7522A`, white text, shadow `0 8px 22px rgba(199,82,42,.35)` | same |

**Scene palette:**
- **Grass:** `#5FA463` `#68AD69` `#55985A` `#73B370`, varied per facet.
  Lip `#4C8F53`.
- **Earth:** stream banks `#7A5636` `#5F4128`. The underside fades from soil
  `#7A5434` to rock `#5D5853`.
- **Pines:** `#2E6F40` `#357A4B` `#3F8553` `#2A6439`. Trunks and logs
  `#5B3A24`, log seat `#6B4429`.
- **Water:** `#58AEE6`, at opacity 0.8 by day and 0.88 at night. Droplets
  `#CFE8FF`.
- **Camp:**
  - tent `#E9A23B`, door `#C7522A`, ground sheet `#6B6660`, pole `#3B2A1E`
  - stones `#8A8580`, rocks `#8E8B86` / `#7A7671`
- **Fire:** flames `#FFD36B` `#FF9A3D` `#F2622E`. Fire light `#FF8A3D`, tent
  light `#FFB45A`.
- **Sky:** sun `#FFD45E` (emissive `#FFC23D`, halo `#FFE08A`), moon
  `#F4F1E4` (halo `#AFC2FF`), clouds and stars `#FFFFFF`.

**Lighting by mode:**

| | Day | Night |
|---|-----|-------|
| Hemisphere sky / ground / intensity | `#DDEFFF` / `#6B8F5E` / 1.15 | `#2B3B6E` / `#0B1024` / 0.32 |
| Directional color / intensity / position | `#FFF1D8` / 2.4 / (9, 14, 7) | `#9FB3FF` / 0.5 / (−9, 14, −7) |
| Fire light intensity | 0.7 | 3.4 |
| Tent light / tent emissive / door emissive | 0 / 0 / 0 | 1.7 / 0.42 / 1.1 |
| Water emissive | 0 | 0.55 |
| Stars / clouds opacity | 0 / 1 | 1 / 0 |
| Exposure (ACES filmic) | 1.0 | 1.12 |

### Shape and components

- **Everything you can press is a pill** (`border-radius: 999px`):
  - primary: campfire fill
  - secondary: a frosted chip (`--chip` background, 1.5px `--chipline`
    border, 6px backdrop blur)
  - the Day/Night toggle: a frosted chip with 4px padding and a filled
    active segment
- **No card grids, no boxed sections, no drop-shadowed panels.** Sections
  are separated by space.
- **List markers** are 6px round dots in the mode's dot color.

### Iconography

Simple stroked line icons: 2px stroke, round caps and joins, `currentColor`.
That covers the sun, the moon and the tent glyph. No filled icon sets, no
emoji.

### Motion

- **Ambient loops:**
  - the island breathes: ±0.14 on a 0.8 rad/s sine, plus a slight tilt
  - auto-rotation at speed 0.45
  - fire flicker
  - sparks with a 1.2–2.6s life
  - falling droplets and slow cloud drift
- **Mode change:**
  - the scene takes a 1.6s smoothstep
  - page colors take 0.9s ease
  - the headline cross-fades over 0.8s with a 6px rise
- **No scroll-triggered entrances.**
- **`prefers-reduced-motion`** removes the breathing and the rotation.

### Layout

- **Desktop:**
  - the scene fills the hero behind the text
  - the island is pushed right with `setViewOffset(−0.19 × width)`
  - the text column starts 6vw from the left, max-width 460px, vertically
    centred
- **Phones (< 760px):**
  - the text sits at the top (78px down, 18px gutters) and the island below
    (`setViewOffset` −0.17 × height)
  - the nav links collapse, and the toggle shows icons only
- **Below the hero:** one calm column, generous space, the same two moods.

## Goals

- A visitor understands what CampBuddy does, and how it feels, within ten
  seconds of landing.
- Much less to read: **≤ 250 words of body copy** across the whole page,
  excluding the footer and the privacy page.
- The rules are stated plainly once, in their own section.
- The hero is a living scene: a low-poly floating campsite with a day/night
  toggle.
- Fast first paint. The text and CTAs render before the 3D scene loads.

## Non-goals

- Community or social features. "Tech that connects people to nature" means
  CampBuddy stays a quiet tool, not a network.
- Building any of the roadmap ideas.
- Changing signup, login or the dashboard, including the dashboard's own
  dark-mode toggle.
- Pricing, blog, OG image, a Maite company page.

## Anti-goals (failure even if it "works")

- A scene that's janky or drains battery on phones, or that blocks reading
  and scrolling.
- Scroll hijacking: no wheel or touch zoom on the canvas.
- Claims the product doesn't keep. No auto-hold, cart or "we move first"
  copy, nothing that contradicts rule 2, and no claims about features not
  yet built (e.g. shared scans).
- The startup-template look: stat rows, feature grids, emoji.

## Approaches considered (for the hero art)

1. **Pixel-art Gaussian splats**
   ([cobanov/pixelart-gaussiansplat](https://github.com/cobanov/pixelart-gaussiansplat),
   three.js + World Labs' Spark). The most distinctive look. But code-authored
   scenes have their lighting baked at build time, so the fire can't flicker.
   It needs WebGL 2, has no published size or mobile numbers, and is
   experimental. Rejected.
2. **three.js low-poly diorama built in code. Chosen.** The fire is fully
   animated, three.js is mature, nothing external is needed, and we control
   the look. The cost is three.js on the landing page (~150 KB gz), handled
   by lazy loading.
3. **Hand-built 2D pixel art on a canvas.** Tiny and works everywhere, but
   flat, with no depth or camera movement. Rejected.

A "pixel look" render mode was prototyped and **rejected by the owner**.
Render smooth, flat-shaded low-poly only.

## Reference prototype

`docs/superpowers/specs/assets/2026-12-01-landing-hero-prototype.html`: a
single-file, throwaway prototype the owner reviewed and approved for look
and behaviour. It is a **reference**, not product code. Port its scene
construction, tuned constants and behaviour into the React app; don't ship
the file. It loads three.js 0.160 from a CDN; the app installs `three` from
npm instead.

What the owner approved in it:

- **The scene** is built entirely from three.js primitives, with no external
  images or models:
  - an irregular floating island: a faceted grassy top, a grass lip, and a
    soil-to-rock cone underneath
  - a stream carved into the grass (a semi-transparent ribbon) that pours
    off the front rim as falling droplets
  - about 11 pine trees on the outer ring, keeping the camp clear
  - a tent: an extruded triangle with a red door, a ground sheet and a pole
  - a campfire: a stone ring, a log teepee, three flickering flame cones, a
    flickering point light, and shader sparks that rise, shrink and fade
  - rocks along the banks and a log seat
- **Motion:**
  - the island "breathes", floating up and down slowly
  - slow auto-rotation
  - `OrbitControls` drag to rotate; zoom and pan disabled; polar angle
    limited
  - *Builder's call, not reviewed in the prototype: drag-to-rotate is for
    mouse and pen only.* On touch screens (`pointer: coarse`) the controls
    are disabled and the canvas uses `touch-action: pan-y`, so a swipe over
    the hero always scrolls the page and the island just auto-rotates.
    Otherwise the hero, which fills most of a phone screen, would trap
    scrolling. That's one of the anti-goals.
- **Day / Night toggle** (a pill in the nav, sun and moon icons):
  - The switch is a ~1.6 s smoothstep transition of the background, the
    hemisphere and directional lights, fire intensity, the tent's inside
    light and emissive glow, water emissive and opacity, star and cloud
    opacity, and exposure.
  - **The sun and moon are both visible discs.** On the toggle the sun arcs
    down and fades as it sets while the moon rises, and the reverse on the
    way back.
  - They sit on an arc in a camera-relative backdrop, so whichever is up
    always stays in the sky in view while dragging. The clouds live in the
    same backdrop, kept right of the headline.
  - The arc constants were fitted for the desktop layout:
    `ARC = { cx: -1, cy: -18, cz: -28, r: 18 }`, sun θ 1.1 → −0.4, moon
    θ 3.55 → 1.7, with visibility fading on `sin θ`.
- **The default mode follows the visitor's clock:** night from 19:00 to
  07:00 local time.
- **The headline changes with the mode:**
  - Day: **"Less refreshing. More campfires."**
  - Night: **"Close the tab. We'll keep watch."**
- **Layout:** the island renders right of the text on desktop and below it
  on phones. This is done with `camera.setViewOffset`, not by moving the
  orbit target (moving the target made the island swing as it rotated).
  Camera distance is 31 on desktop and 44 on narrow screens.
- **No emoji anywhere.**

## Page structure

```
NAV        CampBuddy · How it works · Log in · [Day | Night]
HERO       floating campsite scene (right / below on phones)
           eyebrow · headline (day/night) · one sentence · CTAs
           "You book it yourself · Easy on the parks"
HOW IT WORKS (id="how-it-works")   3 steps, one line each
HOW WE CAMP                        the 4 rules, one sentence each
CLOSING    one line + CTA
FOOTER     CampBuddy is built by Maite · campbuddy@maite.dev · Privacy ·
           "Not affiliated with Recreation.gov"
```

- **The island appears only in the hero.** The sections below are calm,
  text-light and drawn in the same palette, and the **whole page follows the
  day/night toggle**. That replaces the old "fixed light palette with a
  designed-in dark section".
- **No FAQ.** "How we camp" answers what the FAQ used to answer defensively.

### Copy (owner-approved where noted; the rest are drafts the builder may tighten within the word budget)

- **Eyebrow:** "watching recreation.gov · around the clock"
- **Headlines:** as above (approved).
- **Sentence:** "We watch your campground for cancellations and tell you the
  moment a site opens. You book it yourself, so every camper gets a fair
  shot." (approved in the prototype)
- **CTAs:** primary **"Start watching, free"** → `/register`; secondary
  **"How it works"** → `#how-it-works`. These are approved. Using "free" in
  the button is fine; it just isn't a stated rule.
- **How it works:**
  1. Pick a campground and your dates, or a flexible window like "any
     Fri–Sun in July", and your gear.
  2. We watch it, day and night.
  3. The moment a site opens you get an email or Telegram message with a
     link straight to it. Open it and book it yourself.
- **How we camp:** the four rules above, a short title plus one sentence
  each.
- **Closing:** "Your next trip is someone else's cancellation." + "Start
  watching, free".

### Content removed from the page

- The stats strip, the six feature cards, the roadmap, the FAQ, and the
  live-scan-log card.
- All cart and auto-hold wording.
- The roadmap items (Jev site scoring, the Claude trip planner, scans that
  schedule themselves) move to `docs/product/roadmap.md` **as plans, not
  promises**, so they aren't lost.

## Constraints

- **Stack:** React 18 + Vite + Tailwind + TypeScript (`frontend/`). Fonts:
  Bricolage Grotesque + JetBrains Mono, already loaded in `index.html`.
  Colors: the existing `forest`, `campfire`, `sand` and `night` tokens in
  `tailwind.config.ts`.
- **Routing is unchanged:** `HomeRoute` renders `LandingPage` at `/` for
  logged-out visitors. `/privacy` stays.
- **Performance:**
  - Add `three` as a dependency, and load the scene with a **dynamic
    import** (`React.lazy` / `import()`), so text and CTAs paint first and
    three.js lands in its own chunk.
  - Pause rendering when the hero is off-screen (IntersectionObserver) and
    when the tab is hidden.
  - Cap the device pixel ratio at 2, or 1.5 on narrow screens.
  - Use a smaller shadow map on narrow screens.
- **Accessibility:**
  - Under `prefers-reduced-motion`: no breathing and no auto-rotation;
    sparks and flicker may continue gently.
  - The canvas is decorative: `aria-hidden` or `role="img"` with a short
    label.
  - The toggle is a real button group with `aria-pressed` and keyboard
    focus styles.
  - Text contrast holds in both modes.
- **Fallback:** without WebGL (`WebGLRenderer` creation throws, or the lazy
  chunk fails to load), show a static sky gradient for the current mode with
  no scene. The page must remain fully usable.
- **Day/night state:**
  - lives in `LandingPage` and drives both the scene and the page palette
  - the visitor's explicit choice is remembered in `localStorage`, wrapped in
    try/catch, as a per-visitor convenience only; otherwise it follows the
    clock
  - it never touches the dashboard's theme setting
- **Privacy page (builder's call):**
  - **Look:** `/privacy` keeps its fixed light palette. It shares the nav and
    footer, so the nav takes a prop to hide the Day/Night toggle there.
  - **Copy:** its cart and auto-hold lines are rewritten to match what the
    product does. Auto-hold is admin-only (`core/services/scans.py`
    `_require_admin_for_autobook`), so the Recreation.gov login and cart
    lines say they apply only where auto-hold is enabled for an account,
    currently admins only.
- **Page metadata (builder's call):** rewrite the `index.html` title, meta
  description and OG description to the new positioning. They currently say
  we hold the site in your cart.
- **Dashboard theme isolation (builder's call):** the dashboard's dark mode
  puts a `dark` class on the document. The landing page's colors must come
  only from its own day/night state, never from that class.

## Testing

- **Vitest (jsdom, no WebGL):**
  - `LandingPage` renders the nav, hero, how it works, how we camp, closing
    and footer
  - every signup CTA links to `/register` and the nav to `/login`
  - the toggle flips `aria-pressed` and the page mode, and persists it
  - the default mode follows a mocked clock
  - the scene falls back cleanly when WebGL is missing
  - no copy mentions cart, hold or auto-hold
  - a word-count test enforces the ≤ 250-word body budget
- **Unit-test the pure scene parts:** the day/night parameter interpolation,
  `placeOnArc` visibility, the island radius function, and the layout offset
  function.
- **Playwright e2e:** update `e2e/landing.spec.ts` (it currently asserts
  "Sold-out campsite?" and "start a free scan"). Cover the H1 for the active
  mode, the toggle switching the headline, "How it works" scrolling to
  `#how-it-works`, the CTA → `/register`, and the footer → `/privacy`. Run
  it on a narrow viewport too. CI's Chromium has software WebGL, so the
  scene path runs.
- **Before merge:** manual check on a real phone (layout, smoothness,
  battery feel).

## Left to the builder

- Module structure for the scene: e.g. `landing/scene/{island,camp,sky,dayNight,layout}.ts`
  plus a `CampsiteScene.tsx` wrapper.
- How the page palette transitions: CSS variables on the landing root are
  fine.
- Tuning the phone layout of the scene, including sun and moon placement on
  narrow screens. The approved arc constants are for desktop.
- Exact copy edits within the word budget and the approved lines.
- Whether the closing section reuses a small, static, non-3D vignette.

## Decisions log

- **2026-12-01, rule 2 is a description, not a commitment.** "We find it,
  you book it" states how CampBuddy works today. If auto-hold ever reaches
  users, the rule and the hero line change with it.
- **2026-12-01, no separate build plan.** The owner asked for this design to
  be implemented directly.
