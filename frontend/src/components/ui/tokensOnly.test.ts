import { describe, it, expect } from "vitest";

// Every component gets its colors from the design tokens (src/index.css), so
// day and night come for free. A hard-coded hex or a `dark:` override would be
// a color that ignores the mode. Tailwind has no darkMode setting any more, so
// a `dark:` class would follow the device instead of the site's mode: this test
// is what keeps them out.
// (Vite needs each glob's options written inline.)
const primitives = import.meta.glob(["./*.tsx", "!./*.test.tsx"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;

const components = import.meta.glob(
  [
    "../**/*.{ts,tsx}",
    "!../**/*.test.{ts,tsx}",
    // The landing's 3D scene sets three.js material colors, not CSS.
    "!../landing/scene/**",
  ],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

// Pages for signed-in campers and the auth pages carry no emoji or check marks.
// (The landing page has its own copy tests, which allow © and ®.)
const appPages = Object.entries(components).filter(([file]) => !file.startsWith("../landing/"));

describe("ui primitives", () => {
  it("finds the primitives", () => {
    expect(Object.keys(primitives)).toEqual(
      expect.arrayContaining(["./Button.tsx", "./Badge.tsx", "./Segmented.tsx", "./Tabs.tsx"]),
    );
  });

  it.each(["./Button.tsx", "./Tabs.tsx", "./Toggle.tsx", "./Segmented.tsx", "./ChoiceChip.tsx"])("%s is pill-shaped", (file) => {
    expect(primitives[file]).toContain("rounded-full");
    expect(primitives[file]).not.toMatch(/rounded-(md|lg|sm)\b/);
  });
});

describe("every component", () => {
  it("finds the whole app, not just a few files", () => {
    const files = Object.keys(components);
    expect(files.length).toBeGreaterThan(60);
    // Vite names this folder's own files "./Button.tsx", the rest "../scans/…".
    expect(files).toContain("./Button.tsx");
    for (const dir of ["layout", "scans", "wizard", "auth", "settings", "admin", "landing", "design", "feedback", "mode"]) {
      expect(files.some((f) => f.startsWith(`../${dir}/`)), dir).toBe(true);
    }
  });

  it.each(Object.entries(components))("%s has no dark: overrides or hex colors", (_file, src) => {
    expect(src).not.toMatch(/\bdark:/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it.each(appPages)("%s has no emoji or check marks", (_file, src) => {
    expect(src).not.toMatch(/\p{Extended_Pictographic}|[✓✔✗]/u);
  });
});
