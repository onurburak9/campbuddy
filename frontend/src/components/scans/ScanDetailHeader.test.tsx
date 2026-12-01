import { describe, it, expect, vi, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../test/server";
import { ScanDetailHeader } from "./ScanDetailHeader";
import type { Scan } from "../../types/index";

const scan = {
  id: 7, user_id: 1, provider: "RecreationDotGov", name: "Yosemite", status: "active",
  polling_interval: 300, rec_area_ids: [2991], campground_ids: null, campsite_ids: null,
  search_windows: [{ start_date: "2026-07-01", end_date: "2026-07-03", expired: false }], nights: 2,
  days_of_week: null, weekends_only: false, equipment_types: null, notify_via_email: true,
  notify_via_telegram: false, notify_on_new_only: true, auto_book: false, created_at: "2026-06-01T00:00:00Z", last_run_at: null,
} as const satisfies Scan;

const scanWithCampgrounds = {
  id: 7, user_id: 1, provider: "RecreationDotGov", name: "Yosemite", status: "active",
  polling_interval: 600, rec_area_ids: null, campground_ids: [232447], campsite_ids: null,
  search_windows: [{ start_date: "2026-07-01", end_date: "2026-07-03", expired: false }], nights: 2,
  days_of_week: null, weekends_only: false, equipment_types: null, notify_via_email: true,
  notify_via_telegram: false, notify_on_new_only: false, auto_book: false, created_at: "2026-06-01T00:00:00Z", last_run_at: null,
} as const satisfies Scan;

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const inFiveMin = () => new Date(Date.now() + 5 * 60_000).toISOString();

beforeEach(() => {
  server.use(
    http.get("/api/v1/scans/7/stats", () =>
      HttpResponse.json({ sites_found: 0, in_cart: 0, total_runs: 3, success_rate: 100, hit_rate: 0, next_run_at: inFiveMin(), last_run_duration_seconds: 4.1 }),
    ),
    http.get("/api/v1/search/recreation-areas/resolve", () => HttpResponse.json([{ id: 2991, name: "Yosemite National Park" }])),
    http.get("/api/v1/search/campgrounds/resolve", () => HttpResponse.json([{ id: 232447, name: "Upper Pines", recreation_area: "Yosemite National Park" }])),
  );
});

describe("ScanDetailHeader", () => {
  it("pauses an active scan", async () => {
    let paused = false;
    server.use(http.post("/api/v1/scans/7/pause", () => {
      paused = true;
      return HttpResponse.json({ ...scan, status: "paused" });
    }));
    wrap(<ScanDetailHeader scan={scan} onDeleted={vi.fn()} onEdit={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: /pause/i }));
    await waitFor(() => expect(paused).toBe(true));
  });

  it("names the places it watches in the eyebrow, never a raw id", async () => {
    const { container } = wrap(<ScanDetailHeader scan={{ ...scanWithCampgrounds, rec_area_ids: [2991] }} onDeleted={vi.fn()} onEdit={vi.fn()} />);
    expect(container).not.toHaveTextContent(/2991|232447/);
    expect(await screen.findByText("Upper Pines · Yosemite National Park")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: /^Yosemite · / })).toBeInTheDocument();
  });

  it("puts the dates after the name in the title", () => {
    wrap(<ScanDetailHeader scan={scan} onDeleted={vi.fn()} onEdit={vi.fn()} />);
    const title = screen.getByRole("heading", { level: 1 });
    expect(title).toHaveTextContent(/^Yosemite · Jul 1 → 3$/);
    expect(screen.getByText("Yosemite")).toBe(title.firstChild);
  });

  it("counts places when there are several", () => {
    wrap(<ScanDetailHeader scan={{ ...scanWithCampgrounds, campground_ids: [1, 2, 3] }} onDeleted={vi.fn()} onEdit={vi.fn()} />);
    expect(screen.getByText("3 campgrounds")).toBeInTheDocument();
  });

  it("says it's watching and when it checks next", async () => {
    wrap(<ScanDetailHeader scan={scan} onDeleted={vi.fn()} onEdit={vi.fn()} />);
    expect(screen.getByText("Watching")).toBeInTheDocument();
    expect(await screen.findByText("next check in 5 min")).toBeInTheDocument();
  });

  it("says a paused scan is paused, with no next check", async () => {
    wrap(<ScanDetailHeader scan={{ ...scan, status: "paused" }} onDeleted={vi.fn()} onEdit={vi.fn()} />);
    expect(screen.getByText("Paused")).toBeInTheDocument();
    expect(screen.queryByText("Watching")).toBeNull();
    expect(screen.getByRole("button", { name: "Resume" })).toBeInTheDocument();
    expect(screen.queryByText(/next check/)).toBeNull();
  });

  it("keeps Delete off the everyday tabs", () => {
    wrap(<ScanDetailHeader scan={scan} tab="overview" onDeleted={vi.fn()} onEdit={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /delete/i })).toBeNull();
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  });

  it("deletes from the Settings tab after confirm and calls onDeleted", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    server.use(http.delete("/api/v1/scans/7", () => new HttpResponse(null, { status: 204 })));
    const onDeleted = vi.fn();
    wrap(<ScanDetailHeader scan={scan} tab="settings" onDeleted={onDeleted} onEdit={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Delete scan" }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
  });

  it("stacks vertically on mobile and switches to a row at md", () => {
    const { container } = wrap(<ScanDetailHeader scan={scan} onDeleted={vi.fn()} onEdit={vi.fn()} />);
    const header = container.querySelector("header")!;
    expect(header.className).toContain("flex-col");
    expect(header.className).toContain("md:flex-row");
  });
});
