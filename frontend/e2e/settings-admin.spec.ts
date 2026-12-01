import { test, expect, type Page } from "@playwright/test";
import { TEST_USER, mockApi } from "./support/app";

// Account settings and admin (#120): panels on tokens, one orange Save, the
// Recreation.gov login explained, and calm admin tables with masked emails.

const PROFILE = { id: 1, email: TEST_USER.email, telegram_chat_id: null, recreationgov_email: null, scan_limit: 5 };
const USERS = [
  { id: 1, email: "onur@gmail.com", is_admin: true, scan_limit: 5, scans_used: 5, has_telegram: true, created_at: "2026-06-30T10:00:00Z" },
  { id: 2, email: "mae@outlook.com", is_admin: false, scan_limit: 5, scans_used: 2, has_telegram: false, created_at: "2026-10-12T10:00:00Z" },
];
const SCANS = [
  { id: 7, user_id: 2, user_email: "mae@outlook.com", provider: "RecreationDotGov", name: "Upper Pines", status: "active", polling_interval: 300, created_at: "2026-11-02T10:00:00Z" },
];

async function open(page: Page, path: string, { admin = false, mode = "day" as "day" | "night" } = {}) {
  await page.addInitScript((m) => window.localStorage.setItem("campbuddy.mode", m), mode);
  await mockApi(page);
  // Registered after mockApi, so these win.
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ json: { ...TEST_USER, is_admin: admin } }));
  await page.route("**/api/v1/users/me", (route) => route.fulfill({ json: PROFILE }));
  await page.route("**/api/v1/admin/users", (route) => route.fulfill({ json: USERS }));
  await page.route("**/api/v1/admin/scans", (route) => route.fulfill({ json: SCANS }));
  await page.goto(path);
}

test("Settings: alerts, Look and the Recreation.gov login, with one orange Save", async ({ page }) => {
  await open(page, "/settings");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await expect(main.getByLabel("Telegram chat ID")).toBeVisible();
  await expect(page.getByRole("group", { name: "Look" })).toBeVisible();
  await expect(main.getByText("Admins only")).toBeVisible();
  // Not an admin: the explanation, but no login fields.
  await expect(main.getByLabel(/Recreation\.gov password/)).toHaveCount(0);

  const save = main.getByRole("button", { name: "Save" });
  await expect(save).toHaveCSS("background-color", "rgb(199, 82, 42)");
  await expect(main.locator(".bg-accent")).toHaveCount(1);
});

test("Settings: an admin also gets the Recreation.gov login fields", async ({ page }) => {
  await open(page, "/settings", { admin: true });
  await expect(page.getByRole("main").getByLabel(/Recreation\.gov password/)).toBeVisible();
});

test("Admin: users and scans in calm tables, with masked emails", async ({ page }) => {
  await open(page, "/admin", { admin: true });
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "People and scans" })).toBeVisible();
  await expect(main.getByText("o***@gmail.com")).toBeVisible();
  await expect(main.getByText("Camper")).toBeVisible();
  await expect(main).not.toContainText("mae@outlook.com");
  await expect(main.getByRole("columnheader", { name: "Joined" })).toHaveCSS("font-family", /JetBrains Mono/);

  await main.getByRole("tab", { name: "Scans" }).click();
  await expect(main.getByText("m***@outlook.com")).toBeVisible();
  await expect(main.getByText("Watching")).toBeVisible();
});

test("At night, the settings panels lift off the night sky", async ({ page }) => {
  await open(page, "/settings", { mode: "night" });
  const look = page.getByRole("region", { name: "Look" });
  await expect(look).toHaveCSS("background-color", "rgb(24, 33, 63)");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const path of ["/settings", "/admin"]) {
    test(`${path} fits the screen in both modes; tables scroll inside their panel`, async ({ page }) => {
      for (const mode of ["day", "night"] as const) {
        await open(page, path, { admin: true, mode });
        await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      }
    });
  }

  test("an expanded admin scan still scrolls inside its panel", async ({ page }) => {
    await open(page, "/admin", { admin: true });
    // After open()'s mockApi, so these win; the detail loads when the row expands.
    await page.route("**/api/v1/admin/scans/7", (route) =>
      route.fulfill({ json: { ...SCANS[0], rec_area_ids: [2991], campground_ids: null, campsite_ids: null, search_windows: [], nights: 1, days_of_week: null, weekends_only: false, equipment_types: null, notify_via_email: true, notify_via_telegram: false, notify_on_new_only: true, auto_book: false } }));
    await page.route("**/api/v1/admin/scans/7/runs**", (route) => route.fulfill({ json: [] }));
    await page.getByRole("tab", { name: "Scans" }).click();
    await page.getByRole("button", { name: /Expand details for Upper Pines/ }).click();
    await expect(page.getByText("Configuration")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
