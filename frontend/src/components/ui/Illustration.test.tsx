import { describe, expect, it } from "vitest";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { Illustration } from "./Illustration";
import { ILLUSTRATIONS } from "./illustrationSet";

const img = (c: HTMLElement) => c.querySelector("img")!;

describe("Illustration", () => {
  it("serves WebP at 1x and 2x with a PNG fallback", () => {
    const { container } = render(<Illustration name="tent" />);
    expect(container.querySelector("source")).toHaveAttribute("type", "image/webp");
    expect(container.querySelector("source")).toHaveAttribute("srcset", "/illustrations/tent.webp 1x, /illustrations/tent@2x.webp 2x");
    expect(img(container)).toHaveAttribute("src", "/illustrations/tent.png");
    expect(img(container)).toHaveAttribute("srcset", "/illustrations/tent.png 1x, /illustrations/tent@2x.png 2x");
  });

  it("always sets its size so the page doesn't shift", () => {
    const { container } = render(<Illustration name="tent" />);
    expect(img(container)).toHaveAttribute("width", "220");
    expect(img(container)).toHaveAttribute("height", "160");
  });

  it("keeps its proportions at another width", () => {
    const { container } = render(<Illustration name="island" width={180} />);
    expect(img(container)).toHaveAttribute("width", "180");
    expect(img(container)).toHaveAttribute("height", "130");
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

  it("every illustration in the set has its rendered files", () => {
    const dir = join(__dirname, "..", "..", "..", "public", "illustrations");
    for (const { name } of ILLUSTRATIONS) {
      for (const file of [`${name}.png`, `${name}.webp`, `${name}@2x.png`, `${name}@2x.webp`]) {
        const path = join(dir, file);
        expect(existsSync(path), file).toBe(true);
        expect(statSync(path).size, file).toBeGreaterThan(500);
      }
    }
  });
});
