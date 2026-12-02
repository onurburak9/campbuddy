import { describe, it, expect, vi, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { server } from "../../test/server";
import { queryKeys } from "../../hooks/queryKeys";

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: 1, email: "a@b.c", scan_limit: 5, scans_used: 0, has_telegram: true } }),
}));

import { ScanDetailPanel } from "./ScanDetailPanel";
import type { Scan } from "../../types/index";

// Recreation Area coverage (GET /search/recreation-areas/coverage) is fetched
// by the scan form and Configuration card; these tests don't exercise it.
beforeEach(() => {
  server.use(
    http.get("/api/v1/search/recreation-areas/coverage", () => HttpResponse.json([])),
    // The header and the Configuration card name the places a scan watches.
    http.get("/api/v1/search/recreation-areas/resolve", () => HttpResponse.json([])),
    http.get("/api/v1/search/campgrounds/resolve", () => HttpResponse.json([])),
  );
});

const scan4: Scan = {
  id: 4, user_id: 1, provider: "RecreationDotGov", name: "Sequioa", status: "active",
  polling_interval: 600, rec_area_ids: [2931], campground_ids: null, campsite_ids: null,
  search_windows: [{ start_date: "2026-07-01", end_date: "2026-07-03", expired: false }], nights: 2,
  days_of_week: null, weekends_only: false, equipment_types: null, notify_via_email: true,
  notify_via_telegram: false, notify_on_new_only: true, auto_book: false, created_at: "2026-06-01T00:00:00Z", last_run_at: null,
};

const scan5: Scan = {
  id: 5, user_id: 1, provider: "RecreationDotGov", name: "Jul Trip", status: "active",
  polling_interval: 600, rec_area_ids: null, campground_ids: [111], campsite_ids: null,
  search_windows: [{ start_date: "2026-07-10", end_date: "2026-07-12", expired: false }], nights: 2,
  days_of_week: null, weekends_only: false, equipment_types: null, notify_via_email: true,
  notify_via_telegram: false, notify_on_new_only: true, auto_book: false, created_at: "2026-06-01T00:00:00Z", last_run_at: null,
};

const emptyStats = { sites_found: 0, in_cart: 0, total_runs: 0, success_rate: 0, hit_rate: 0 };

/** Shows the current URL and steps browser history back, to check push vs. replace. */
function Probe() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <div data-testid="where">{pathname}</div>
      <button onClick={() => navigate(-1)}>history-back</button>
    </>
  );
}

function stubScan4() {
  server.use(
    http.get("/api/v1/scans/4", () => HttpResponse.json(scan4)),
    http.get("/api/v1/scans/4/stats", () => HttpResponse.json(emptyStats)),
    http.get("/api/v1/scans/4/stats/daily", () => HttpResponse.json([])),
    http.get("/api/v1/scans/4/runs", () => HttpResponse.json([])),
    http.get("/api/v1/scans/4/runs/count", () => HttpResponse.json({ total: 0 })),
    http.get("/api/v1/scans/4/results", () => HttpResponse.json([])),
    // Overview/Settings resolve area and campground names for display.
    http.get("/api/v1/search/*", () => HttpResponse.json([])),
  );
}

/** Renders the panel for scan `scanId` with browser history `entries`, the last one current. */
function renderPanel(scanId: number, entries: string[]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
        <ScanDetailPanel scanId={scanId} onDeleted={vi.fn()} />
        <Probe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const selectedTab = () => screen.getByRole("tab", { selected: true });

describe("ScanDetailPanel", () => {
  it("remounts tab content when switching scans — Settings tab shows new scan name", async () => {
    server.use(
      http.get("/api/v1/scans/4", () => HttpResponse.json(scan4)),
      http.get("/api/v1/scans/5", () => HttpResponse.json(scan5)),
      http.get("/api/v1/scans/4/stats", () => HttpResponse.json(emptyStats)),
      http.get("/api/v1/scans/5/stats", () => HttpResponse.json(emptyStats)),
      http.get("/api/v1/scans/4/stats/daily", () => HttpResponse.json([])),
      http.get("/api/v1/scans/5/stats/daily", () => HttpResponse.json([])),
      http.get("/api/v1/scans/4/runs", () => HttpResponse.json([])),
      http.get("/api/v1/scans/5/runs", () => HttpResponse.json([])),
      http.get("/api/v1/scans/4/results", () => HttpResponse.json([])),
      http.get("/api/v1/scans/5/results", () => HttpResponse.json([])),
    );

    // ONE stable QueryClient shared across both renders.
    // Pre-seeding scan5 into the cache before the rerender is the critical step:
    // it ensures useScan(5) returns data immediately (no loading flash), so
    // ScanDetailPanel stays fully mounted when scanId switches from 4 → 5.
    // Without key={scan.id} on the tab-content div, useScanFormState keeps its
    // once-initialised state ("Sequioa") and the test correctly fails.
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const { rerender } = render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/scans/4"]}>
          <ScanDetailPanel scanId={4} onDeleted={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Wait for scan 4 header to appear
    await waitFor(() => expect(screen.getByText("Sequioa")).toBeInTheDocument());

    // The header's Edit opens the Settings tab's form
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("tab", { name: /settings/i })).toHaveAttribute("aria-selected", "true");

    // The Settings form should show "Sequioa" in the name input
    await waitFor(() =>
      expect(screen.getByDisplayValue("Sequioa")).toBeInTheDocument()
    );

    // Pre-seed scan5 into the cache so the rerender has NO loading state.
    // Without this, the isLoading→false transition naturally remounts SettingsTab
    // even without key={scan.id}, making the test a false positive.
    qc.setQueryData(queryKeys.scan(5), scan5);

    // Switch to scan 5 — reuse the SAME qc instance so only the scanId prop changes.
    // Because scan5 is already cached, ScanDetailPanel stays mounted through the
    // transition. Only key={scan.id} on the tab-content div forces SettingsTab to
    // remount and re-initialise useScanFormState with the new scan's values.
    // The URL still names the Settings tab, so the panel stays on it.
    rerender(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/scans/4"]}>
          <ScanDetailPanel scanId={5} onDeleted={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Wait for scan 5 header
    await waitFor(() => expect(screen.getByText("Jul Trip")).toBeInTheDocument());

    // A new scan starts on the summary; open its form.
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));

    // The Settings tab should now show "Jul Trip" — NOT "Sequioa"
    await waitFor(() =>
      expect(screen.getByDisplayValue("Jul Trip")).toBeInTheDocument()
    );
    expect(screen.queryByDisplayValue("Sequioa")).toBeNull();
  });

  it.each([
    ["/scans/4", "Overview"],
    ["/scans/4/results", "Results"],
    ["/scans/4/runs", "Run history"],
    ["/scans/4/settings", "Settings"],
  ])("opens %s on the %s tab", async (path, tab) => {
    stubScan4();
    renderPanel(4, [path]);
    await waitFor(() => expect(screen.getByText("Sequioa")).toBeInTheDocument());
    expect(selectedTab()).toHaveTextContent(tab);
  });

  it("falls back to Overview for an unknown tab segment", async () => {
    stubScan4();
    renderPanel(4, ["/scans/4/bogus"]);
    await waitFor(() => expect(screen.getByText("Sequioa")).toBeInTheDocument());
    expect(selectedTab()).toHaveTextContent("Overview");
  });

  it("puts the tab in the URL, replacing the history entry", async () => {
    stubScan4();
    renderPanel(4, ["/dashboard", "/scans/4"]);
    await waitFor(() => expect(screen.getByText("Sequioa")).toBeInTheDocument());

    await userEvent.click(screen.getByRole("tab", { name: "Results" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/scans/4/results");
    expect(selectedTab()).toHaveTextContent("Results");

    await userEvent.click(screen.getByRole("tab", { name: "Run history" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/scans/4/runs");

    await userEvent.click(screen.getByRole("tab", { name: "Overview" }));
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/scans\/4$/);

    // Tab switches replaced the scan's entry, so one step back is the list.
    await userEvent.click(screen.getByRole("button", { name: "history-back" }));
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/dashboard$/);
  });

  it("Edit switches to the Settings tab in the URL", async () => {
    stubScan4();
    renderPanel(4, ["/scans/4"]);
    await waitFor(() => expect(screen.getByText("Sequioa")).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/scans/4/settings");
    expect(selectedTab()).toHaveTextContent("Settings");
  });

  it("shows the not-found hare with a link back when the API returns 404", async () => {
    server.use(http.get("/api/v1/scans/404", () => HttpResponse.json({ detail: "Scan not found" }, { status: 404 })));
    renderPanel(404, ["/dashboard", "/scans/404/results"]);
    await waitFor(() => expect(screen.getByRole("heading", { name: "This scan wandered off." })).toBeInTheDocument());
    expect(document.querySelector('img[src="/illustrations/notfound-day.png"]')).toBeInTheDocument();
    await userEvent.click(screen.getByRole("link", { name: /back to your scans/i }));
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/dashboard$/);
  });

  it("shows an error instead of spinning forever when loading fails", async () => {
    server.use(http.get("/api/v1/scans/4", () => HttpResponse.json({ detail: "boom" }, { status: 500 })));
    renderPanel(4, ["/scans/4"]);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Couldn't load this scan" })).toBeInTheDocument());
    expect(screen.getByRole("link", { name: /back to your scans/i })).toBeInTheDocument();
    // A server error isn't a missing scan, so it gets no picture.
    expect(document.querySelector('img[src^="/illustrations/"]')).toBeNull();
  });
});
