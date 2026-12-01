import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindConfig from "../../tailwind.config";
import { TOKEN_GROUPS } from "./tokens";

// Reads the token blocks straight from the stylesheet. Checks that the app uses
// exactly the mockups' values, and that every token the app, Tailwind and
// /design refer to is defined. (Vitest turns CSS imports into empty strings,
// so the files are read from disk.)
const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, "../index.css"), "utf8");
const mockup = readFileSync(join(here, "../../../docs/design/app-mockups.html"), "utf8");

function block(selector: string, source = css): Record<string, string> {
  const match = source.match(new RegExp(`${selector.replace(/[[\]"]/g, "\\$&")}\\s*\\{([^}]*)\\}`));
  if (!match) throw new Error(`no ${selector} block`);
  const out: Record<string, string> = {};
  for (const [, name, value] of match[1].matchAll(/(--[\w-]+):\s*([^;]+);/g)) out[name] = value.trim();
  return out;
}

const day = block('[data-mode="day"]');
const night = block('[data-mode="night"]');

/** Spell a color one way: lower case, no spaces, 0.1 rather than .10. */
function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/(^|[(,])\./g, "$10.")
    .replace(/(\.\d*?)0+(?=[,)])/g, "$1")
    .replace(/\.(?=[,)])/g, "");
}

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

  it("paints the page itself from tokens", () => {
    const body = css.match(/\bbody\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(body).toContain("bg-page");
    expect(body).toContain("text-ink");
    // The mockups set Bricolage on every page, the app included.
    expect(body).toContain("font-display");
    expect(body).not.toMatch(/dark:|#[0-9a-f]{3,8}\b/i);
  });

  it("picks the night set only from data-mode, never a dark class", () => {
    const tour = readFileSync(join(here, "tour.css"), "utf8");
    for (const sheet of [css, tour]) expect(sheet).not.toMatch(/\.dark\b/);
    // The tour's colors are tokens too, so it follows day and night by itself.
    expect(tour).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    // Tailwind's dark: variant follows the same attribute.
    expect(tailwindConfig.darkMode).toEqual(["variant", '&:is([data-mode="night"] *)']);
  });

  it.each([
    ["day", day, {}],
    ["night", night, day],
  ] as const)("matches the mockups' %s values exactly", (_mode, own, inherited) => {
    const mode = _mode as "day" | "night";
    const wanted = block(`[data-mode="${mode}"]`, mockup);
    const actual = { ...inherited, ...own } as Record<string, string>;
    expect(Object.keys(wanted).length).toBeGreaterThan(20);
    for (const [name, value] of Object.entries(wanted)) {
      expect(actual, `${mode} ${name}`).toHaveProperty(name);
      expect(normalize(actual[name]), `${mode} ${name}`).toBe(normalize(value));
    }
  });
});
