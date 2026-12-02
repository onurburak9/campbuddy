import { test, expect, type Route } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  // A logged-out visitor: the rules page is public.
  await page.route("**/api/v1/**", (route) => route.fulfill({ status: 401, body: "" }));
});

test("the footer links to the design rules page", async ({ page }) => {
  await page.goto("/privacy");
  await page.getByRole("contentinfo").getByRole("link", { name: "Design" }).click();
  await expect(page).toHaveURL(/\/design$/);
  await expect(page.getByRole("heading", { level: 1, name: "A quiet evening at camp." })).toBeVisible();
});

test("each mode panel reads its own token values from the stylesheet", async ({ page }) => {
  await page.goto("/design");
  const day = page.getByTestId("design-day").first();
  const night = page.getByTestId("design-night").first();
  await expect(day.getByTestId("value--bg")).toHaveText("#eef5fa");
  await expect(night.getByTestId("value--bg")).toHaveText("#0c1230");
  await expect(day.getByTestId("value--accent")).toHaveText("#c7522a");
  // The panels really paint with their mode's tokens.
  await expect(day).toHaveCSS("background-color", "rgb(238, 245, 250)");
  await expect(night).toHaveCSS("background-color", "rgb(12, 18, 48)");
});

test("the campfire button and pills render from tokens in both modes", async ({ page }) => {
  await page.goto("/design");
  for (const mode of ["day", "night"]) {
    const primitives = page.getByTestId(`design-${mode}`).nth(1);
    const primary = primitives.getByRole("button", { name: "Start watching" });
    await expect(primary).toHaveCSS("background-color", "rgb(199, 82, 42)");
    await expect(primary).toHaveCSS("color", "rgb(255, 255, 255)");
    const radius = await primary.evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius));
    expect(radius).toBeGreaterThan(100); // rounded-full
  }
  const dayInk = await page.getByTestId("design-day").nth(1).getByRole("button", { name: "Edit scan" }).evaluate((el) => getComputedStyle(el).color);
  const nightInk = await page.getByTestId("design-night").nth(1).getByRole("button", { name: "Edit scan" }).evaluate((el) => getComputedStyle(el).color);
  expect(dayInk).toBe("rgb(19, 48, 31)");
  expect(nightInk).toBe("rgb(240, 239, 237)");
});

test("the mode switch follows the device until someone picks", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/design");
  const html = page.locator("html");
  const root = page.locator("main").locator("..");
  await expect(html).toHaveAttribute("data-mode", "night");
  await page.getByRole("group", { name: "Mode" }).getByRole("button", { name: "Day" }).click();
  await expect(html).toHaveAttribute("data-mode", "day");
  await expect(root).toHaveCSS("background-color", "rgb(238, 245, 250)");
});

test("every illustration holds its space before it loads, then loads", async ({ page }) => {
  // Hold the pictures back, so each box is measured before its file arrives.
  const held: Route[] = [];
  await page.route("**/illustrations/**", (route) => void held.push(route));
  await page.goto("/design", { waitUntil: "domcontentloaded" });
  const lists = ["Scenes", "Cast and props"].map((name) => page.getByRole("list", { name }));
  await expect(lists[1]).toBeAttached();
  for (const list of lists) {
    for (const img of await list.getByRole("img").all()) {
      // Without a box of its own a lazy image shifts the page when it lands, or never loads at all.
      const box = await img.boundingBox();
      expect(box?.width ?? 0, (await img.getAttribute("alt")) ?? "").toBeGreaterThan(0);
      expect(box?.height ?? 0, (await img.getAttribute("alt")) ?? "").toBeGreaterThan(0);
    }
  }
  await page.unroute("**/illustrations/**");
  for (const route of held) await route.continue();
  for (const list of lists) {
    for (const img of await list.getByRole("img").all()) {
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    }
  }
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the rules page fits the screen", async ({ page }) => {
    await page.goto("/design");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
