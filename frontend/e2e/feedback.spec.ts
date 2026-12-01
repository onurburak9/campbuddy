import { test, expect, type Page } from "@playwright/test";
import { makeScan, mockApi } from "./support/app";

// The feedback button lives in the sidebar, which slides with a CSS transform.
// A transformed ancestor traps `position: fixed`, so the dialog must render
// outside it, over the whole page.
async function openFeedback(page: Page) {
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Send feedback" }).filter({ visible: true }).first().click();
  return page.getByRole("dialog", { name: "Send feedback" });
}

test.beforeEach(async ({ page }) => {
  await mockApi(page, undefined, { scans: [makeScan()] });
});

test("the feedback dialog opens over the whole page, not inside the sidebar", async ({ page }) => {
  const dialog = await openFeedback(page);
  await expect(dialog).toBeVisible();
  const box = (await dialog.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.width).toBeGreaterThan(380);
  // Centered on the page, well clear of the 64px sidebar.
  expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(2);

  const backdrop = page.getByTestId("feedback-backdrop");
  const shade = (await backdrop.boundingBox())!;
  expect(shade.width).toBe(viewport.width);
  expect(shade.height).toBe(viewport.height);

  await expect(dialog.getByRole("textbox")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the feedback dialog fits the screen", async ({ page }) => {
    const dialog = await openFeedback(page);
    await expect(dialog).toBeVisible();
    const box = (await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.width).toBeGreaterThan(300);
  });
});
