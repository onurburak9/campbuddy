import { test, expect, type Page } from "@playwright/test";
import { makeResult, makeScan, mockApi } from "./support/app";

// The scan detail page (#118) in a real browser: the four tabs on tokens, the
// one campfire button for an open site, and no cart wording for a regular user.

const SCAN = makeScan({ id: 22, name: "Yosemite July" });
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
// The fixture user isn't an admin, so even a carted result must not say so.
const OPEN = makeResult({ id: 1, site_name: "Site 088", first_seen_at: hoursAgo(2), last_seen_at: hoursAgo(0), cart_added: true });
const GONE = makeResult({
  id: 2, site_name: "Site 064", is_available: false, first_seen_at: hoursAgo(30), last_seen_at: hoursAgo(29.7),
});

async function open(page: Page, path: string, mode: "day" | "night" = "day") {
  await page.addInitScript((m) => window.localStorage.setItem("campbuddy.mode", m), mode);
  await mockApi(page, undefined, { scans: [SCAN], results: [OPEN, GONE] });
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: /Yosemite July/ })).toBeVisible();
}

test("Overview: the numbers, the checks, and a campfire button to book the open site", async ({ page }) => {
  await open(page, "/scans/22");
  await expect(page.getByText("Watching")).toBeVisible();
  await expect(page.getByText("Open now", { exact: true })).toBeVisible();
  const openSite = page.getByRole("region", { name: "Open now" });
  await expect(openSite).toContainText("Site 088 opened 2 hr ago");
  const book = openSite.getByRole("link", { name: "Book on Recreation.gov →" });
  await expect(book).toHaveAttribute("href", "https://www.recreation.gov/camping/campsites/1001");
  await expect(book).toHaveCSS("background-color", "rgb(199, 82, 42)");
  // The 14-day charts and the configuration card stay.
  await expect(page.getByText("Last 14 days")).toBeVisible();
  await expect(page.getByText("Configuration")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/cart/i);
});

test("Results: open rows get the book button, and All brings back the faded gone ones", async ({ page }) => {
  await open(page, "/scans/22/results");
  await page.getByRole("button", { name: "Flat" }).click();
  const show = page.getByRole("group", { name: "Show" });
  // Something is open, so the tab starts on Open now.
  await expect(show.getByRole("button", { name: "Open now" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("link", { name: "Book on Recreation.gov →" })).toHaveCount(1);
  await expect(page.getByText("Someone else booked it")).toHaveCount(0);

  await show.getByRole("button", { name: "All" }).click();
  await expect(page.getByText("Someone else booked it")).toBeVisible();
  await expect(page.getByText(/open for 18 min/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Book on Recreation.gov →" })).toHaveCount(1);
  await expect(page.locator("body")).not.toContainText(/cart/i);
});

test("Settings: a readable summary with Edit, the switches, and Delete in the header", async ({ page }) => {
  await open(page, "/scans/22/settings");
  await expect(page.getByRole("heading", { name: "What we watch" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "How we tell you" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete scan" })).toBeVisible();

  // A switch's label flips it too.
  const newOnly = page.getByRole("switch", { name: "Only new openings" });
  await expect(newOnly).toHaveAttribute("aria-checked", "true");
  await page.getByText("Only new openings", { exact: true }).click();
  await expect(newOnly).toHaveAttribute("aria-checked", "false");

  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByLabel("Scan name (optional)")).toHaveValue("Yosemite July");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByLabel("Scan name (optional)")).toHaveCount(0);
});

test("At night, panels lift off the night sky", async ({ page }) => {
  await open(page, "/scans/22", "night");
  await expect(page.getByRole("region", { name: "Open now" })).toHaveCSS("background-color", "rgb(24, 33, 63)");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const tab of ["", "/results", "/runs", "/settings"]) {
    test(`/scans/22${tab} fits the screen in both modes`, async ({ page }) => {
      for (const mode of ["day", "night"] as const) {
        await open(page, `/scans/22${tab}`, mode);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      }
    });
  }
});
