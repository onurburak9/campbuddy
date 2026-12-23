import type { Page, Route } from "@playwright/test";

export const TEST_USER = {
  id: 1,
  email: "e2e@campbuddy.test",
  scan_limit: 5,
  scans_used: 0,
  has_telegram: false,
  is_admin: false,
};

export const YOSEMITE = { id: 2991, name: "Yosemite National Park", type: "Park", state: "CA" };

/** A YYYY-MM-DD date built from local parts, offset from today. */
export function isoDaysFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

export type CreatedScanBody = Record<string, unknown>;
type Row = Record<string, unknown>;

/** A complete scan row, as GET /scans/:id returns it. */
export function makeScan(overrides: Row = {}): Row {
  return {
    id: 22, user_id: 1, provider: "RecreationDotGov", name: "Yosemite July", status: "active",
    polling_interval: 600, rec_area_ids: [YOSEMITE.id], campground_ids: null, campsite_ids: null,
    search_windows: [{ start_date: isoDaysFromToday(30), end_date: isoDaysFromToday(33), expired: false }],
    nights: 2, days_of_week: null, weekends_only: false, equipment_types: null,
    notify_via_email: true, notify_via_telegram: false, notify_on_new_only: true, auto_book: false,
    created_at: new Date().toISOString(), last_run_at: null,
    ...overrides,
  };
}

/** A complete result row, as GET /scans/:id/results returns it. */
export function makeResult(overrides: Row = {}): Row {
  const now = new Date().toISOString();
  return {
    id: 1, scan_run_id: 1, scan_id: 22, campsite_id: "1001", facility_id: "232447",
    facility_name: "Upper Pines", recreation_area_id: String(YOSEMITE.id), recreation_area: YOSEMITE.name,
    site_name: "Site 042", campsite_type: "STANDARD NONELECTRIC",
    booking_date: isoDaysFromToday(30), booking_end_date: isoDaysFromToday(32),
    booking_url: "https://www.recreation.gov/camping/campsites/1001",
    first_seen_at: now, last_seen_at: now, is_available: true, cart_added: false, cart_error: null, notified: true,
    ...overrides,
  };
}

/**
 * Serves every /api/v1 call from a single handler so there is no route-ordering
 * ambiguity, and so an unstubbed call fails loudly instead of reaching the dead
 * dev-server proxy.
 *
 * `scans` and `results` seed the signed-in user's data; a scan created through
 * the wizard joins the list too. Any other scan id gets a 404, like the real API.
 * With `signedOut`, /auth/me returns 401 until a POST /auth/login.
 */
export async function mockApi(
  page: Page,
  onCreateScan?: (body: CreatedScanBody) => void,
  { scans = [], results = [], signedOut = false }: { scans?: Row[]; results?: Row[]; signedOut?: boolean } = {},
) {
  const userScans = [...scans];
  let signedIn = !signedOut;

  await page.addInitScript(() => {
    // Suppress the driver.js onboarding tours; their overlay swallows clicks.
    localStorage.setItem("campbuddy:tour-seen:welcome", "1");
    localStorage.setItem("campbuddy:tour-seen:wizard", "1");
    localStorage.setItem("campbuddy:tour-seen:wizard-dates", "1");
  });

  // The campground map's tiles: an empty world, so no test reaches the network.
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    route.request().url().endsWith("/planet")
      ? route.fulfill({ json: { tilejson: "3.0.0", tiles: ["https://tiles.openfreemap.org/t/{z}/{x}/{y}.pbf"], minzoom: 0, maxzoom: 14 } })
      : route.fulfill({ status: 204 }));

  await page.route("**/api/v1/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/api/v1", "");
    const method = route.request().method();
    const json = (body: unknown) => route.fulfill({ json: body });

    if (path === "/auth/me") {
      return signedIn ? json(TEST_USER) : route.fulfill({ status: 401, json: { detail: "Not authenticated" } });
    }
    if (path === "/auth/login" && method === "POST") {
      signedIn = true;
      return route.fulfill({ status: 204 });
    }
    if (path === "/scans" && method === "GET") return json(userScans);
    if (path === "/scans" && method === "POST") {
      const body = route.request().postDataJSON() as CreatedScanBody;
      onCreateScan?.(body);
      const created = makeScan({ ...body, id: 99, status: "active", created_at: new Date().toISOString() });
      userScans.push(created);
      return json(created);
    }
    const scanMatch = path.match(/^\/scans\/(\d+)(\/.*)?$/);
    if (scanMatch && method === "GET") {
      const id = Number(scanMatch[1]);
      const sub = scanMatch[2] ?? "";
      const scan = userScans.find((s) => s.id === id);
      if (!scan) return route.fulfill({ status: 404, json: { detail: "Scan not found" } });
      if (sub === "") return json(scan);
      if (sub === "/stats") {
        return json({ sites_found: 0, in_cart: 0, total_runs: 1, success_rate: 1, hit_rate: 0 });
      }
      if (sub === "/stats/daily") return json([]);
      if (sub === "/results") {
        // One page is enough for these fixtures; later pages are empty.
        const firstPage = (url.searchParams.get("page") ?? "1") === "1";
        return json(firstPage ? results.filter((r) => r.scan_id === id) : []);
      }
      if (sub === "/runs/count") return json({ total: 0 });
      if (sub === "/runs") return json([]);
    }
    if (path === "/search/recreation-areas" || path === "/search/recreation-areas/resolve") {
      return json([YOSEMITE]);
    }
    if (path.startsWith("/search/")) return json([]);
    if (path.startsWith("/scans/")) return json({});

    return route.fulfill({ status: 404, json: { detail: `unstubbed ${method} ${path}` } });
  });
}

/** Loads the dashboard and opens the new-scan wizard on its first step. */
export async function openWizard(page: Page) {
  await page.goto("/dashboard");
  // Targeted by data-tour rather than name: "New scan" also substring-matches
  // the empty-state's "+ New Scan" button once the scan list has loaded.
  const newScan = page.locator('[data-tour="new-scan-button"]');
  await newScan.waitFor();
  await newScan.click();
}

/** Completes step 1 (Provider & Sites) by adding a recreation area by ID. */
export async function completeProviderStep(page: Page) {
  await page.getByLabel("Add by ID").first().fill(String(YOSEMITE.id));
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
  await page.getByRole("button", { name: /^Next:/ }).click();
}

/** Opens the nth search-window row's range-picker popover. */
export async function openWindowPicker(page: Page, index: number) {
  const name = index === 0 ? "Search dates" : `Search dates (range ${index + 1})`;
  await page.getByRole("button", { name }).click();
}

/**
 * Clicks a day (by ISO date) in the currently-open range-picker popover,
 * paging forward with "Next month" until the target day is rendered.
 */
export async function pickDay(page: Page, iso: string) {
  const cell = page.locator(`[data-day-iso="${iso}"]`);
  for (let i = 0; i < 24 && !(await cell.isVisible()); i++) {
    await page.getByRole("button", { name: "Next month" }).click();
  }
  await cell.click();
}

/** Closes the currently-open range-picker popover. */
export async function closeWindowPicker(page: Page) {
  await page.getByRole("button", { name: "Done" }).click();
}

/** Fills the nth search-window row via its range-picker calendar. */
export async function fillWindow(page: Page, index: number, start: string, end: string) {
  await openWindowPicker(page, index);
  await pickDay(page, start);
  await pickDay(page, end);
  await closeWindowPicker(page);
}

/** Current start/end values of every window's trigger, in DOM order. */
export async function dateValues(page: Page): Promise<string[]> {
  return page.locator("[data-start-date]").evaluateAll((els) =>
    els.flatMap((el) => [el.getAttribute("data-start-date") ?? "", el.getAttribute("data-end-date") ?? ""]),
  );
}

/** Weekday of a YYYY-MM-DD string, read at local noon to dodge UTC parsing. */
export function weekdayOf(iso: string): number {
  return new Date(`${iso}T12:00:00`).getDay();
}

export function nightsBetween(start: string, end: string): number {
  const ms = new Date(`${end}T12:00:00`).getTime() - new Date(`${start}T12:00:00`).getTime();
  return Math.round(ms / 86_400_000);
}
