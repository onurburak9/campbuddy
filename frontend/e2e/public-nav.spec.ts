import { test, expect } from "@playwright/test";
import { mockApi } from "./support/app";

// The public pages' top bar: the logo always goes home, and a signed-in
// visitor is offered Dashboard, never Log in.

test("signed out, the logo on an auth page goes to the landing page", async ({ page }) => {
  await mockApi(page, undefined, { signedOut: true });
  await page.goto("/register");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Log in" })).toBeVisible();

  await nav.getByRole("link", { name: "CampBuddy" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1, name: /Less refreshing|Close the tab/ })).toBeVisible();
});

test("signed in, public pages offer Dashboard, and the logo goes to the dashboard", async ({ page }) => {
  await mockApi(page);
  await page.goto("/privacy");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Log in" })).toHaveCount(0);

  await nav.getByRole("link", { name: "CampBuddy" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('[data-tour="new-scan-button"]')).toBeVisible();
});
