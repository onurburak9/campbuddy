#!/usr/bin/env node
// Renders the low-poly illustrations to image files.
//
//   npm run render:illustrations
//
// Bundles scripts/illustrations/entry.ts (three.js plus the landing scene's
// builders) with Vite, opens it in headless Chromium from @playwright/test,
// and writes transparent PNG and WebP at 1x and 2x to public/illustrations/.
// It also writes a review sheet to docs/design/illustrations-sheet.png.
//
// The Gobkit animals are loaded from assets/illustrations-src/gobkit/ (CC0).
// Output is deterministic for a given machine: models are seeded and the
// camera and lights are fixed.
import { build } from "vite";
import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const outDir = join(root, "public", "illustrations");
const gobkitDir = join(root, "assets", "illustrations-src", "gobkit");
const sheetPath = resolve(root, "..", "docs", "design", "illustrations-sheet.png");
const ORIGIN = "http://illustrations.local";

async function bundle() {
  const result = await build({
    configFile: false,
    logLevel: "warn",
    root,
    build: {
      write: false,
      minify: false,
      lib: { entry: join(here, "illustrations", "entry.ts"), formats: ["iife"], name: "Illustrations" },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  });
  const output = (Array.isArray(result) ? result[0] : result).output;
  return output.find((o) => o.type === "chunk").code;
}

async function main() {
  const code = await bundle();
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    const page = await browser.newPage();
    page.on("pageerror", (e) => console.error("page error:", e.message));
    if (process.env.DEBUG) { page.on("console", (m) => console.log("[page]", m.text())); await page.addInitScript(() => { window.DEBUG = true; }); }
    await page.route(`${ORIGIN}/**`, async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/") {
        return route.fulfill({ contentType: "text/html", body: "<!doctype html><meta charset=utf-8><script src=/entry.js></script>" });
      }
      if (path === "/entry.js") return route.fulfill({ contentType: "text/javascript", body: code });
      const m = path.match(/^\/gobkit\/([A-Za-z0-9]+\.(glb|png))$/);
      if (m) {
        const body = await readFile(join(gobkitDir, m[1]));
        return route.fulfill({ contentType: m[2] === "glb" ? "model/gltf-binary" : "image/png", body });
      }
      return route.fulfill({ status: 404, body: "" });
    });
    await page.goto(`${ORIGIN}/`);
    await page.waitForFunction(() => typeof window.renderAll === "function");
    const files = await page.evaluate(() => window.renderAll());

    await mkdir(outDir, { recursive: true });
    const sizes = [];
    for (const [name, dataUrl] of Object.entries(files)) {
      const buf = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
      if (name === "__sheet.png") {
        await mkdir(dirname(sheetPath), { recursive: true });
        await writeFile(sheetPath, buf);
        continue;
      }
      await writeFile(join(outDir, name), buf);
      sizes.push([name, buf.length]);
    }
    for (const [name, bytes] of sizes.sort()) console.log(`${name.padEnd(22)} ${(bytes / 1024).toFixed(1)} KB`);
    console.log(`wrote ${sizes.length} files to ${outDir}`);
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
