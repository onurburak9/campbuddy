import { test, expect, type Page } from "@playwright/test";

const MODE_KEY = "campbuddy.mode";

test.beforeEach(async ({ page }) => {
  // Logged-out visitor: every API call is unauthenticated.
  await page.route("**/api/v1/**", (route) => route.fulfill({ status: 401, body: "" }));
});

async function openIn(page: Page, mode: "day" | "night") {
  // Seed only once, so a reload keeps whatever the visitor chose since.
  await page.addInitScript(([key, value]) => {
    if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, value);
  }, [MODE_KEY, mode]);
  await page.goto("/");
}

test("logged-out visitors see the landing page at /", async ({ page }) => {
  await openIn(page, "day");
  await expect(page.getByRole("heading", { level: 1, name: /Less refreshing\. More campfires\./ })).toBeVisible();

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "How it works" }).click();
  await expect(page.locator("#how-it-works")).toBeInViewport();

  await page.getByRole("link", { name: "Start watching, free" }).first().click();
  await expect(page).toHaveURL(/\/register$/);
});

test("the day/night toggle switches the page and the headline", async ({ page }) => {
  await openIn(page, "day");
  // The site-wide mode lives on <html>.
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-mode", "day");

  await page.getByRole("button", { name: "Night" }).click();
  await expect(root).toHaveAttribute("data-mode", "night");
  await expect(page.getByRole("heading", { level: 1, name: /Close the tab\. We'll keep watch\./ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Night" })).toHaveAttribute("aria-pressed", "true");

  // The choice is remembered.
  await page.reload();
  await expect(root).toHaveAttribute("data-mode", "night");
});

test("the campsite scene renders in the hero", async ({ page }) => {
  await openIn(page, "night");
  const canvas = page.locator("#top canvas");
  // The dev server compiles the three.js chunk on first request.
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  const box = await canvas.boundingBox();
  expect(box!.width).toBeGreaterThan(300);
  expect(box!.height).toBeGreaterThan(300);
});

for (const mode of ["day", "night"] as const) {
  test(`contour dividers separate the sections by ${mode}`, async ({ page }) => {
    await openIn(page, mode);
    const dividers = page.getByTestId("contour-divider");
    await expect(dividers).toHaveCount(3);
    for (const d of await dividers.all()) {
      await d.scrollIntoViewIfNeeded();
      await expect(d).toBeVisible();
    }
  });
}

test("privacy page is reachable from the footer", async ({ page }) => {
  await openIn(page, "day");
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Day or night" })).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the page fits the screen and a swipe over the hero scrolls", async ({ page }) => {
    await openIn(page, "day");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // Touch screens give swipes back to the page instead of rotating the island.
    await expect(page.locator("#top canvas")).toHaveCSS("touch-action", "pan-y", { timeout: 20_000 });
  });

  test("the contour dividers span the screen", async ({ page }) => {
    await openIn(page, "day");
    const dividers = page.getByTestId("contour-divider");
    await expect(dividers).toHaveCount(3);
    for (const d of await dividers.all()) {
      await d.scrollIntoViewIfNeeded();
      await expect(d).toBeVisible();
      expect((await d.boundingBox())!.width).toBeCloseTo(390, 0);
    }
  });
});
