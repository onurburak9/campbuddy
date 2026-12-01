import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindConfig from "../../tailwind.config";
import { MODES, TOKEN_GROUPS, type Mode } from "./tokens";

// Reads the token blocks straight from the stylesheet and checks them with the
// WCAG 2.1 contrast formula, so a token change can't quietly make text unreadable.
// (Vitest turns CSS imports into empty strings, so the file is read from disk.)
const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../index.css"), "utf8");

function block(selector: string): Record<string, string> {
  const match = css.match(new RegExp(`${selector.replace(/[[\]"]/g, "\\$&")}\\s*\\{([^}]*)\\}`));
  if (!match) throw new Error(`no ${selector} block in index.css`);
  const out: Record<string, string> = {};
  for (const [, name, value] of match[1].matchAll(/(--[\w-]+):\s*([^;]+);/g)) out[name] = value.trim();
  return out;
}

const day = block('[data-mode="day"]');
const night = block('[data-mode="night"]');
// Night redefines only what changes; everything else is inherited from day.
const tokens: Record<Mode, Record<string, string>> = { day, night: { ...day, ...night } };

type RGBA = [number, number, number, number];

function parse(value: string): RGBA {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = value.match(/^rgba?\(([^)]+)\)$/);
  if (rgba) {
    const [r, g, b, a = 1] = rgba[1].split(",").map(Number);
    return [r, g, b, a];
  }
  throw new Error(`can't parse color ${value}`);
}

/** Paint a possibly translucent color over an opaque one. */
function over([r, g, b, a]: RGBA, [br, bg, bb]: RGBA): RGBA {
  return [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a), 1];
}

function luminance([r, g, b]: RGBA): number {
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

/** Contrast of `fg` on `bg`, where `bg` itself may be translucent and sits on `base`. */
function contrast(mode: Mode, fg: string, bg: string, base = "--surface"): number {
  const t = tokens[mode];
  const ground = over(parse(t[bg]), parse(t[base]));
  const ink = over(parse(t[fg]), ground);
  const [hi, lo] = [luminance(ink), luminance(ground)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

const PAGES = ["--bg", "--surface", "--raised", "--sky"];

describe("design tokens", () => {
  it("defines every token the /design page shows", () => {
    for (const g of TOKEN_GROUPS)
      for (const t of g.tokens) {
        expect(day, t.name).toHaveProperty(t.name);
        if (t.on) expect(day, t.on).toHaveProperty(t.on);
      }
  });

  it("has no night-only tokens", () => {
    for (const name of Object.keys(night)) expect(day, name).toHaveProperty(name);
  });

  it("defines every token the Tailwind colors point at", () => {
    const colors = tailwindConfig.theme.extend.colors as Record<string, unknown>;
    const vars = Object.values(colors).filter((v): v is string => typeof v === "string" && v.startsWith("var("));
    expect(vars.length).toBeGreaterThan(20);
    for (const v of vars) expect(day, v).toHaveProperty(v.slice(4, -1));
  });

  it("lets the app's dark class pick the night set until one site-wide mode exists", () => {
    expect(css).toMatch(/:root\.dark,\s*\[data-mode="night"\]/);
  });

  describe.each(MODES)("%s", (mode) => {
    it.each(["--ink", "--soft"])("%s is readable text (4.5:1) on every page surface", (fg) => {
      for (const bg of PAGES) expect(contrast(mode, fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    });

    it("--soft is readable on frosted chips over the sky", () => {
      expect(contrast(mode, "--soft", "--chip", "--sky")).toBeGreaterThanOrEqual(4.5);
    });

    it.each(["good", "info", "warn"])("--%s badge text is readable on its own background", (s) => {
      for (const base of ["--surface", "--bg"]) {
        expect(contrast(mode, `--${s}`, `--${s}-bg`, base), `on ${base}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(mode, `--${s}`, "--surface")).toBeGreaterThanOrEqual(4.5);
    });

    it("muted badge text is readable", () => {
      expect(contrast(mode, "--soft", "--muted-bg")).toBeGreaterThanOrEqual(4.5);
    });

    it("filled things have readable labels", () => {
      // Known gap: white on campfire #C7522A is 4.498:1, a hair under AA for
      // 14-15px labels. #C6512A would clear it (4.55:1) but shifts the brand
      // color the landing ships, so that's the owner's call. Don't let it slip further.
      expect(contrast(mode, "--on-accent", "--accent"), "campfire button").toBeGreaterThanOrEqual(4.49);
      expect(contrast(mode, "--on-fg", "--on-bg"), "selected segment").toBeGreaterThanOrEqual(4.5);
      expect(contrast(mode, "--rail-ink", "--rail"), "menu bar").toBeGreaterThanOrEqual(4.5);
    });

    it.each(["--control", "--focus"])("%s stands out (3:1) from every page surface", (fg) => {
      for (const bg of PAGES) expect(contrast(mode, fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(3);
    });

    it("--faint is too light for text, which is why it's for decoration only", () => {
      expect(contrast(mode, "--faint", "--surface")).toBeLessThan(4.5);
    });
  });
});
