import { test, expect } from "@playwright/test";
import { YOSEMITE, mockApi, openWizard } from "./support/app";

// Issue #69 — selecting a Recreation Area shows which campgrounds the scan will
// actually poll, and what it leaves out.
const COVERAGE = [{
  rec_area_id: YOSEMITE.id,
  covered: [
    { id: 232450, name: "Lower Pines" },
    { id: 232447, name: "Upper Pines" },
    { id: 232446, name: "Wawona" },
  ],
  not_monitored: [{ id: 999001, name: "Example Walk-In Campground", reason: "not_reservable" }],
}];

test.describe("scan wizard — campground coverage", () => {
  test.beforeEach(async ({ page }) => {
    await mockApi(page);
    // Registered after mockApi, so Playwright matches it first.
    await page.route("**/api/v1/search/recreation-areas/coverage?*", (route) => route.fulfill({ json: COVERAGE }));
    await openWizard(page);
    await page.getByLabel("Add by ID").first().fill(String(YOSEMITE.id));
    await page.getByRole("button", { name: "Add", exact: true }).first().click();
  });

  test("summarises coverage collapsed, and expands into linked names", async ({ page }) => {
    const covered = page.getByTestId("area-covered");
    await expect(covered).toContainText("Covers 3 reservable campgrounds");
    await expect(page.getByRole("link", { name: "Upper Pines" })).toBeHidden();

    await covered.getByRole("button", { name: /show list/i }).click();
    await expect(page.getByRole("link", { name: "Upper Pines" })).toHaveAttribute(
      "href", "https://www.recreation.gov/camping/campgrounds/232447",
    );
    await expect(page.getByTestId("area-not-monitored")).toContainText("1 not monitored");
    await expect(page.getByTestId("coverage-total")).toContainText("3 campgrounds");
  });
});
