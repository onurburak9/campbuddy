import { test, expect, type Page } from "@playwright/test";
import { YOSEMITE, fillWindow, isoDaysFromToday, makeResult, makeScan, mockApi, openWizard, type CreatedScanBody } from "./support/app";

// Issue #28: campgrounds on a map, to pick from in the wizard and to see where sites are open.
const COVERAGE = [{
  rec_area_id: YOSEMITE.id,
  covered: [
    { id: 232447, name: "Upper Pines", latitude: 37.7361, longitude: -119.5625 },
    { id: 232446, name: "Wawona", latitude: 37.573, longitude: -119.665 },
    { id: 10346420, name: "Tuolumne Horse Campsites", latitude: null, longitude: null },
  ],
  not_monitored: [],
}];

const stubCoverage = (page: Page) =>
  page.route("**/api/v1/search/recreation-areas/coverage?*", (route) => route.fulfill({ json: COVERAGE }));

async function openWizardOnYosemite(page: Page) {
  await openWizard(page);
  await page.getByLabel("Add by ID").first().fill(String(YOSEMITE.id));
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
}

test("picks a campground from its pin, and creates the scan with it", async ({ page }) => {
  let created: CreatedScanBody | undefined;
  await mockApi(page, (body) => { created = body; });
  await stubCoverage(page);
  await openWizardOnYosemite(page);

  await page.getByRole("button", { name: "Wawona, watched" }).click();
  const map = page.getByTestId("wizard-map");
  await expect(map).toContainText("Watched, along with 2 others.");
  await expect(page.getByTestId("coverage-total")).toContainText("3 campgrounds");
  await expect(map.getByRole("link", { name: /Wawona on Google Maps/ })).toHaveAttribute("target", "_blank");

  await map.getByRole("button", { name: "Watch only this one" }).click();
  await expect(page.getByTestId("coverage-total")).toContainText("1 campground");
  await expect(page.getByRole("button", { name: "Upper Pines, not watched" })).toBeVisible();

  await page.getByRole("button", { name: /^Next:/ }).click();
  await page.getByRole("button", { name: /add window/i }).click();
  await fillWindow(page, 0, isoDaysFromToday(30), isoDaysFromToday(33));
  await page.getByRole("button", { name: /^Next:/ }).click();
  await page.getByRole("button", { name: /^Next:/ }).click();
  await page.getByRole("button", { name: "Create scan" }).click();
  await expect.poll(() => created?.campground_ids).toEqual([232446]);
});

test("works at phone width, including a campground with no location", async ({ page }) => {
  await mockApi(page);
  await stubCoverage(page);
  await openWizardOnYosemite(page);
  await page.setViewportSize({ width: 390, height: 844 });

  const map = page.getByTestId("wizard-map");
  await map.getByRole("button", { name: "Tuolumne Horse Campsites" }).click();
  await map.getByRole("button", { name: "Watch only this one" }).click();
  await expect(page.getByTestId("coverage-total")).toContainText("1 campground");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("shows where sites are open on the scan page, and goes to them", async ({ page }) => {
  await mockApi(page, undefined, {
    scans: [makeScan()],
    results: [
      makeResult(),
      makeResult({ id: 2, campsite_id: "2001", facility_id: "232446", facility_name: "Wawona", site_name: "Site 7" }),
    ],
  });
  await stubCoverage(page);
  await page.goto("/scans/22");

  const card = page.getByRole("region", { name: "Where we're looking" });
  await card.getByRole("button", { name: "Upper Pines, 1 site open" }).click();
  await expect(card.getByRole("status")).toContainText("1 site open now");
  await card.getByRole("link", { name: "See open sites" }).click();

  await expect(page).toHaveURL(/\/scans\/22\/results\?campground=232447$/);
  await expect(page.getByText("Site 042")).toBeVisible();
  await expect(page.getByText("Site 7")).toBeHidden();
  await expect(page.locator("summary").filter({ hasText: /^.?Wawona/ })).toBeHidden();
  await page.getByRole("button", { name: "Show all campgrounds" }).click();
  // Back to every campground, grouped and folded as usual.
  await expect(page.locator("summary").filter({ hasText: /^.?Wawona/ })).toBeVisible();
});
