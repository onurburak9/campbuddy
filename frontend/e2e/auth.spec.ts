import { test, expect, type Page } from "@playwright/test";

// The auth pages sit on the landing page's sky, with a frosted card in the
// middle, in the site-wide day/night mode (data-mode on <html>).

const MODE_KEY = "campbuddy.mode";

const PAGES = [
  { path: "/login", title: "Log in" },
  { path: "/register", title: "Create an account" },
  { path: "/forgot-password", title: "Forgot password?" },
  { path: "/reset-password?token=abc", title: "Set a new password" },
];

test.beforeEach(async ({ page }) => {
  // A logged-out visitor.
  await page.route("**/api/v1/**", (route) => route.fulfill({ status: 401, body: "" }));
});

async function openIn(page: Page, path: string, mode: "day" | "night") {
  await page.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [MODE_KEY, mode]);
  await page.goto(path);
}

const html = (page: Page) => page.locator("html");
/** The full-bleed sky behind the card: the auth layout's root, around <main>. */
const sky = (page: Page) => page.getByRole("main").locator("..");

test("a night pick paints the night sky, and Day switches it back", async ({ page }) => {
  await openIn(page, "/login", "night");
  await expect(page.getByRole("heading", { level: 1, name: "Log in" })).toBeVisible();
  await expect(html(page)).toHaveAttribute("data-mode", "night");
  await expect(sky(page)).toHaveCSS("background-color", "rgb(12, 18, 48)");

  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Day" }).click();
  await expect(html(page)).toHaveAttribute("data-mode", "day");
  await expect(sky(page)).toHaveCSS("background-color", "rgb(191, 224, 247)");
});

test("the main button on each page is the campfire one", async ({ page }) => {
  const buttons = ["Log in", "Create account", "Send link", "Save password"];
  for (const [i, { path, title }] of PAGES.entries()) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByRole("button", { name: buttons[i] })).toHaveCSS("background-color", "rgb(199, 82, 42)");
  }
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const { path, title } of PAGES) {
    test(`${path} fits the screen in both modes`, async ({ page }) => {
      for (const mode of ["day", "night"] as const) {
        await openIn(page, path, mode);
        await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
        await expect(html(page)).toHaveAttribute("data-mode", mode);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      }
    });
  }
});
