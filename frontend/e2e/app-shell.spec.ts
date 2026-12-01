import { test, expect, type Locator, type Page } from "@playwright/test";
import { makeScan, mockApi } from "./support/app";

// The app shell (#117): the menu bar, the scan list and the page are three
// clearly different zones, by day and at night, on desktop and on phones.

const SCANS = [makeScan(), makeScan({ id: 23, name: "Upper Pines", status: "paused" })];

/** Token values from src/index.css, as the browser reports them. */
const ZONES = {
  day: {
    rail: "rgb(19, 48, 31)", railOn: "rgba(250, 249, 246, 0.14)",
    list: "rgb(255, 255, 255)", page: "rgb(238, 245, 250)", openScan: "rgb(238, 245, 250)",
  },
  night: {
    rail: "rgb(6, 10, 24)", railOn: "rgba(240, 239, 237, 0.12)",
    list: "rgb(17, 25, 51)", page: "rgb(12, 18, 48)", openScan: "rgb(26, 35, 66)",
  },
};

const menuBar = (page: Page) => page.locator("nav").filter({ has: page.getByRole("link", { name: "Settings" }) });
const scanList = (page: Page) => page.locator("aside", { has: page.locator('[data-tour="scans-list"]') });
const frame = (page: Page) => page.locator("#root > div");
const bg = (locator: Locator) => locator.evaluate((el) => getComputedStyle(el).backgroundColor);

for (const mode of ["day", "night"] as const) {
  test(`three distinct zones by ${mode}`, async ({ page }) => {
    await mockApi(page, undefined, { scans: SCANS });
    await page.emulateMedia({ colorScheme: mode === "night" ? "dark" : "light" });
    await page.goto("/scans/22");

    await expect(menuBar(page)).toHaveCSS("background-color", ZONES[mode].rail);
    await expect(scanList(page)).toHaveCSS("background-color", ZONES[mode].list);
    await expect(frame(page)).toHaveCSS("background-color", ZONES[mode].page);
    const colors = [await bg(menuBar(page)), await bg(scanList(page)), await bg(frame(page))];
    expect(new Set(colors).size).toBe(3);

    // The open scan is tinted and marked; the paused one says so.
    const open = scanList(page).getByRole("button", { name: /Yosemite July/ });
    await expect(open).toHaveAttribute("aria-current", "page");
    await expect(open).toHaveCSS("background-color", ZONES[mode].openScan);
    await expect(scanList(page).getByRole("button", { name: /Upper Pines/ })).toContainText("paused");

    // The menu bar marks where you are with a soft fill.
    await expect(menuBar(page).getByRole("link", { name: "Scans" })).toHaveCSS("background-color", ZONES[mode].railOn);
    await expect(menuBar(page).getByRole("link", { name: "Settings" })).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  });
}

test("the scan list says when a watching scan last checked", async ({ page }) => {
  const twoMinutesAgo = new Date(Date.now() - 2 * 60_000).toISOString();
  await mockApi(page, undefined, {
    scans: [makeScan({ last_run_at: twoMinutesAgo }), makeScan({ id: 23, name: "Upper Pines", status: "paused", last_run_at: twoMinutesAgo })],
  });
  await page.goto("/scans/22");

  await expect(scanList(page).getByRole("button", { name: /Yosemite July/ })).toContainText("checked 2 min ago");
  // A paused scan says it's paused, not when it last looked.
  await expect(scanList(page).getByRole("button", { name: /Upper Pines/ })).not.toContainText("checked");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const mode of ["day", "night"] as const) {
    test(`the top bar and the scan list are distinct by ${mode}`, async ({ page }) => {
      await mockApi(page, undefined, { scans: SCANS });
      await page.emulateMedia({ colorScheme: mode === "night" ? "dark" : "light" });
      await page.goto("/dashboard");

      const topBar = page.locator("header", { has: page.getByRole("button", { name: "Open menu" }) });
      await expect(topBar).toHaveCSS("background-color", ZONES[mode].rail);
      await expect(scanList(page)).toHaveCSS("background-color", ZONES[mode].list);

      // The drawer opens the same rail.
      await topBar.getByRole("button", { name: "Open menu" }).click();
      await expect(menuBar(page)).toBeInViewport();
      await expect(menuBar(page)).toHaveCSS("background-color", ZONES[mode].rail);
    });
  }
});
