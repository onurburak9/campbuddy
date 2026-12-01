import { test, expect } from "@playwright/test";
import { mockApi, TEST_USER } from "./support/app";

// "/" is the landing page for everyone and the dashboard lives at /dashboard.
// On public pages the logo always goes to the landing page; signed in, a
// Dashboard chip takes the place of Log in.

const LANDING_HEADLINE = /Less refreshing|Close the tab/;

test("signed out, the logo on an auth page goes to the landing page", async ({ page }) => {
  await mockApi(page, undefined, { signedOut: true });
  await page.goto("/register");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Log in" })).toBeVisible();

  await nav.getByRole("link", { name: "CampBuddy" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1, name: LANDING_HEADLINE })).toBeVisible();
});

test("signed in, the landing page stays reachable and Dashboard opens the app", async ({ page }) => {
  await mockApi(page);
  await page.goto("/privacy");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Log in" })).toHaveCount(0);

  await nav.getByRole("link", { name: "CampBuddy" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1, name: LANDING_HEADLINE })).toBeVisible();

  await nav.getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('[data-tour="new-scan-button"]')).toBeVisible();
});

test("signed in, the landing page's orange button opens the dashboard", async ({ page }) => {
  await mockApi(page);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Start watching, free" })).toHaveCount(0);
  await page.locator("#top").getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('[data-tour="new-scan-button"]')).toBeVisible();
});

test("signed out, /dashboard asks you to log in and then opens it", async ({ page }) => {
  await mockApi(page, undefined, { signedOut: true });
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel("Email").fill(TEST_USER.email);
  await page.getByLabel("Password").fill("pw");
  await page.getByRole("button", { name: "Log in" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('[data-tour="new-scan-button"]')).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the signed-in landing page fits the screen", async ({ page }) => {
    await mockApi(page);
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Dashboard" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
