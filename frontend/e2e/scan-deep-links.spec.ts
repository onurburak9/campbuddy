import { test, expect, type Page } from "@playwright/test";
import { makeResult, makeScan, mockApi, TEST_USER } from "./support/app";

// Issue #91 — the open scan and tab live in the URL, so a refresh or a shared
// link reopens the same view, and browser back returns to the scan list.
const SCAN = makeScan({ id: 22, name: "Yosemite July" });
const OTHER = makeScan({ id: 23, name: "Big Sur Weekend" });
const RESULT = makeResult({ scan_id: 22, facility_name: "Upper Pines" });

async function expectScanOnTab(page: Page, name: string, tab: string) {
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByRole("tab", { selected: true })).toHaveText(tab);
  await expect(page.locator('[aria-current="page"]')).toContainText(name);
}

test.describe("scan deep links", () => {
  test.beforeEach(async ({ page }) => {
    await mockApi(page, undefined, { scans: [SCAN, OTHER], results: [RESULT] });
  });

  test("opening /scans/:id/results directly survives a refresh", async ({ page }) => {
    await page.goto("/scans/22/results");
    await expectScanOnTab(page, "Yosemite July", "Results");
    await expect(page.getByText("Upper Pines").first()).toBeVisible();

    await page.reload();

    await expect(page).toHaveURL(/\/scans\/22\/results$/);
    await expectScanOnTab(page, "Yosemite July", "Results");
    await expect(page.getByText("Upper Pines").first()).toBeVisible();
  });

  test("clicking a scan and switching tabs updates the URL; back returns to the list", async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: /Big Sur Weekend/ }).click();
    await expect(page).toHaveURL(/\/scans\/23$/);
    await expectScanOnTab(page, "Big Sur Weekend", "Overview");

    await page.getByRole("tab", { name: "Run History" }).click();
    await expect(page).toHaveURL(/\/scans\/23\/runs$/);
    await page.getByRole("tab", { name: "Settings" }).click();
    await expect(page).toHaveURL(/\/scans\/23\/settings$/);

    // Tab switches replace the entry, so one back step leaves the scan.
    await page.goBack();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator('[aria-current="page"]')).toHaveCount(0);
  });

  test("an unknown scan id shows the not-found state with a way back", async ({ page }) => {
    await page.goto("/scans/999/results");
    await expect(page.getByRole("heading", { name: "This scan wandered off." })).toBeVisible();
    await page.getByRole("link", { name: /back to your scans/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});

test.describe("scan deep links when signed out", () => {
  test("login returns to the scan page the visitor opened", async ({ page }) => {
    await mockApi(page, undefined, { scans: [SCAN], results: [RESULT], signedOut: true });

    await page.goto("/scans/22/results");
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel("Email").fill(TEST_USER.email);
    await page.getByLabel("Password").fill("pw");
    await page.getByRole("button", { name: "Log in" }).click();

    await expect(page).toHaveURL(/\/scans\/22\/results$/);
    await expectScanOnTab(page, "Yosemite July", "Results");
  });
});
