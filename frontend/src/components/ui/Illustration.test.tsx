import { afterEach, describe, expect, it } from "vitest";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { Illustration } from "./Illustration";
import { ILLUSTRATIONS, ILLUSTRATION_MODES, illustrationFile } from "./illustrationSet";
import { MODE_KEY, ModeProvider } from "../../contexts/ModeContext";

const img = (c: HTMLElement) => c.querySelector("img")!;
const DIR = join(__dirname, "..", "..", "..", "public", "illustrations");
/** The design doc's budget for one 2× WebP. */
const BUDGET = 60 * 1024;

afterEach(() => localStorage.clear());

describe("Illustration", () => {
  it("serves the day render as WebP at 1x and 2x, with a PNG fallback", () => {
    const { container } = render(<Illustration name="tent" />);
    expect(container.querySelector("source")).toHaveAttribute("type", "image/webp");
    expect(container.querySelector("source")).toHaveAttribute("srcset", "/illustrations/tent-day.webp 1x, /illustrations/tent-day@2x.webp 2x");
    expect(img(container)).toHaveAttribute("src", "/illustrations/tent-day.png");
    expect(img(container)).toHaveAttribute("srcset", "/illustrations/tent-day.png 1x, /illustrations/tent-day@2x.png 2x");
  });

  it("serves the night render at night", () => {
    localStorage.setItem(MODE_KEY, "night");
    const { container } = render(
      <ModeProvider>
        <Illustration name="login" />
      </ModeProvider>,
    );
    expect(container.querySelector("source")).toHaveAttribute("srcset", "/illustrations/login-night.webp 1x, /illustrations/login-night@2x.webp 2x");
    expect(img(container)).toHaveAttribute("src", "/illustrations/login-night.png");
  });

  it("always sets its size so the page doesn't shift", () => {
    const { container } = render(<Illustration name="login" />);
    expect(img(container)).toHaveAttribute("width", "240");
    expect(img(container)).toHaveAttribute("height", "207");
  });

  it("keeps its proportions at another width", () => {
    const { container } = render(<Illustration name="first" width={240} />);
    expect(img(container)).toHaveAttribute("width", "240");
    expect(img(container)).toHaveAttribute("height", "155");
  });

  it("is decorative and lazy by default", () => {
    const { container } = render(<Illustration name="fox" />);
    expect(img(container)).toHaveAttribute("alt", "");
    expect(img(container)).toHaveAttribute("aria-hidden", "true");
    expect(img(container)).toHaveAttribute("loading", "lazy");
  });

  it("is announced when given alt text", () => {
    const { getByRole } = render(<Illustration name="fox" alt="A fox" loading="eager" />);
    const el = getByRole("img", { name: "A fox" });
    expect(el).not.toHaveAttribute("aria-hidden");
    expect(el).toHaveAttribute("loading", "eager");
  });
});

describe("the rendered files", () => {
  it("every illustration has its day and night files, and each 2x WebP fits the 60 KB budget", () => {
    for (const { name } of ILLUSTRATIONS) {
      for (const mode of ILLUSTRATION_MODES) {
        for (const scale of [1, 2] as const) {
          for (const ext of ["webp", "png"] as const) {
            const file = illustrationFile(name, mode, scale, ext);
            const path = join(DIR, file);
            expect(existsSync(path), file).toBe(true);
            expect(statSync(path).size, file).toBeGreaterThan(500);
            if (scale === 2 && ext === "webp") expect(statSync(path).size, file).toBeLessThanOrEqual(BUDGET);
          }
        }
      }
    }
  });

  it("nothing else is shipped beside them", () => {
    const expected = new Set(
      ILLUSTRATIONS.flatMap(({ name }) =>
        ILLUSTRATION_MODES.flatMap((mode) => ([1, 2] as const).flatMap((scale) => (["webp", "png"] as const).map((ext) => illustrationFile(name, mode, scale, ext)))),
      ),
    );
    expect(readdirSync(DIR).filter((f) => !expected.has(f))).toEqual([]);
  });

  it("names are unique", () => {
    const names = ILLUSTRATIONS.map((i) => i.name);
    expect(new Set(names).size).toBe(names.length);
  });
});
