import { test, expect, type Page } from "@playwright/test";
import { TEST_USER, mockApi } from "./support/app";

// One day/night mode for the whole site (#112): it follows the device until
// the visitor picks, and a pick on any page applies to every page.

const MODE_KEY = "campbuddy.mode";
const html = (page: Page) => page.locator("html");
/** The app's menu bar, painted with the --rail token. */
const menuBar = (page: Page) => page.locator("nav").filter({ has: page.getByRole("link", { name: "Settings" }) });
const RAIL = { day: "rgb(19, 48, 31)", night: "rgb(6, 10, 24)" };
/**
 * The dashboard's welcome heading still colors itself with a dark: class, so it
 * shows that dark: follows the mode too. Drop this once no dark: is left (#116–#121).
 */
const welcome = (page: Page) => page.getByRole("heading", { name: "Welcome to CampBuddy" });
const WELCOME_NIGHT = "rgb(204, 204, 204)";

async function logIn(page: Page) {
  await page.getByLabel("Email").fill(TEST_USER.email);
  await page.getByLabel("Password").fill("pw");
  await page.getByRole("button", { name: "Log in" }).click();
}

test("a first visit follows the device on every page, live", async ({ page }) => {
  await mockApi(page, undefined, { signedOut: true });
  await page.emulateMedia({ colorScheme: "dark" });

  for (const path of ["/", "/login", "/design"]) {
    await page.goto(path);
    await expect(html(page), path).toHaveAttribute("data-mode", "night");
  }

  // The device switches at sunrise; the open page follows without a reload.
  await page.emulateMedia({ colorScheme: "light" });
  await expect(html(page)).toHaveAttribute("data-mode", "day");
});

test("a toggle on the landing page carries into the dashboard", async ({ page }) => {
  await mockApi(page, undefined, { signedOut: true });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(html(page)).toHaveAttribute("data-mode", "day");

  await page.getByRole("group", { name: "Day or night" }).getByRole("button", { name: "Night" }).click();
  await expect(html(page)).toHaveAttribute("data-mode", "night");

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Log in" }).click();
  await expect(html(page)).toHaveAttribute("data-mode", "night");
  const authToggle = page.getByRole("group", { name: "Day or night" });
  await expect(authToggle.getByRole("button", { name: "Night" })).toHaveAttribute("aria-pressed", "true");
  await logIn(page);

  // The dashboard is night too, the tokens and the old dark: classes alike.
  await expect(menuBar(page)).toBeVisible();
  await expect(html(page)).toHaveAttribute("data-mode", "night");
  await expect(menuBar(page)).toHaveCSS("background-color", RAIL.night);
  await expect(welcome(page)).toHaveCSS("color", WELCOME_NIGHT);

  // And it survives a reload.
  await page.reload();
  await expect(menuBar(page)).toHaveCSS("background-color", RAIL.night);
  expect(await page.evaluate((key) => localStorage.getItem(key), MODE_KEY)).toBe("night");
});

test("the menu bar and Look switch the mode, and Match my device goes back to the device", async ({ page }) => {
  await mockApi(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/settings");
  await expect(html(page)).toHaveAttribute("data-mode", "night");

  await menuBar(page).getByRole("button", { name: "Switch to day" }).click();
  await expect(html(page)).toHaveAttribute("data-mode", "day");
  await expect(menuBar(page)).toHaveCSS("background-color", RAIL.day);

  const look = page.getByRole("group", { name: "Look" });
  await expect(look.getByRole("button", { name: "Day" })).toHaveAttribute("aria-pressed", "true");
  await look.getByRole("button", { name: "Match my device" }).click();
  await expect(html(page)).toHaveAttribute("data-mode", "night");
  expect(await page.evaluate((key) => localStorage.getItem(key), MODE_KEY)).toBeNull();
});

test("an existing dashboard theme carries over", async ({ page }) => {
  await mockApi(page);
  await page.emulateMedia({ colorScheme: "light" });
  // Saved by the old dashboard toggle; seeded once so the carry-over is observable.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) {
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("theme", "dark");
    }
  });
  await page.goto("/dashboard");
  await expect(menuBar(page)).toHaveCSS("background-color", RAIL.night);
  await expect(welcome(page)).toHaveCSS("color", WELCOME_NIGHT);
  const stored = await page.evaluate((key) => [localStorage.getItem(key), localStorage.getItem("theme")], MODE_KEY);
  expect(stored).toEqual(["night", null]);
});
