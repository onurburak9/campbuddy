import { describe, it, expect, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../test/server";
import { AdminScansTab } from "./AdminScansTab";

vi.mock("../../api/search", () => ({
  search: {
    resolveRecreationAreas: vi.fn().mockResolvedValue([]),
    resolveCampgrounds: vi.fn().mockResolvedValue([]),
    resolveCampsites: vi.fn().mockResolvedValue([]),
    coverage: vi.fn().mockResolvedValue([]),
  },
}));

function renderTab() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><AdminScansTab /></QueryClientProvider>);
}

const SCAN = {
  id: 1, user_id: 1, user_email: "user@e.com", provider: "RecreationDotGov",
  name: "Yosemite", status: "active", polling_interval: 300, created_at: "2026-01-01T00:00:00Z",
};

describe("AdminScansTab", () => {
  it("renders a row per scan with owner and status", async () => {
    server.use(http.get("/api/v1/admin/scans", () => HttpResponse.json([SCAN])));
    renderTab();
    // The owner's address is masked, as everywhere in admin.
    expect(await screen.findByText("u***@e.com")).toBeInTheDocument();
    expect(screen.queryByText("user@e.com")).not.toBeInTheDocument();
    expect(screen.getByText("Yosemite")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("Watching")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  it("pauses an active scan and reflects the new status", async () => {
    let status = "active";
    server.use(
      http.get("/api/v1/admin/scans", () => HttpResponse.json([{ ...SCAN, status }])),
      http.post("/api/v1/admin/scans/1/pause", () => {
        status = "paused";
        return HttpResponse.json({ ...SCAN, status });
      }),
    );
    renderTab();
    await screen.findByText("Yosemite");
    await userEvent.click(screen.getByRole("button", { name: "Pause" }));
    await screen.findByRole("button", { name: "Resume" });
  });

  it("deletes a scan after confirmation", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    let deleted = false;
    server.use(
      http.get("/api/v1/admin/scans", () => HttpResponse.json([SCAN])),
      http.delete("/api/v1/admin/scans/1", () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderTab();
    await screen.findByText("Yosemite");
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(confirmSpy).toHaveBeenCalled();
    await waitFor(() => expect(deleted).toBe(true));
    confirmSpy.mockRestore();
  });

  it("shows an empty state when there are no scans", async () => {
    server.use(http.get("/api/v1/admin/scans", () => HttpResponse.json([])));
    renderTab();
    expect(await screen.findByText("No scans found.")).toBeInTheDocument();
  });

  it("shows an error state when the fetch fails", async () => {
    server.use(http.get("/api/v1/admin/scans", () => new HttpResponse(null, { status: 500 })));
    renderTab();
    expect(await screen.findByText("Failed to load scans.")).toBeInTheDocument();
  });

  it("shows an error banner when an action fails", async () => {
    server.use(
      http.get("/api/v1/admin/scans", () => HttpResponse.json([SCAN])),
      http.post("/api/v1/admin/scans/1/pause", () => new HttpResponse(null, { status: 500 })),
    );
    renderTab();
    await screen.findByText("Yosemite");
    await userEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(await screen.findByText("Action failed. Please try again.")).toBeInTheDocument();
  });

  it("expands a row to show scan detail on click and collapses on a second click", async () => {
    server.use(
      http.get("/api/v1/admin/scans", () => HttpResponse.json([SCAN])),
      http.get("/api/v1/admin/scans/1", () => HttpResponse.json({
        id: 1, user_id: 1, user_email: "user@e.com", provider: "RecreationDotGov",
        name: "Yosemite", status: "active", polling_interval: 300,
        rec_area_ids: null, campground_ids: null, campsite_ids: null,
        search_windows: [], nights: 1, days_of_week: null, weekends_only: false,
        notify_via_email: true, notify_via_telegram: false, notify_on_new_only: true,
        created_at: "2026-01-01T00:00:00Z",
      })),
      http.get("/api/v1/admin/scans/1/runs", () => HttpResponse.json([])),
    );
    renderTab();
    await screen.findByText("Yosemite");
    expect(screen.queryByText("Configuration")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /expand details/i }));
    expect(await screen.findByText("Configuration")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /collapse details/i }));
    expect(screen.queryByText("Configuration")).not.toBeInTheDocument();
  });
});

describe("AdminScansTab, health and filters", () => {
  const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  const soon = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
  const healthy = { ...SCAN, id: 1, name: "Healthy", user_id: 2, last_run_at: ago(3), next_run_at: soon(2), checks_ok_24h: 100, failing: false, auto_book: false };
  const failing = { ...SCAN, id: 2, name: "Broken", user_id: 3, user_email: "other@e.com", created_at: "2025-12-01T00:00:00Z", last_run_at: ago(1), next_run_at: soon(4), checks_ok_24h: 20, failing: true, auto_book: false };
  const paused = { ...SCAN, id: 3, name: "Resting", user_id: 2, status: "paused", last_run_at: null, next_run_at: null, checks_ok_24h: null, failing: false, auto_book: false };

  const names = () => within(screen.getByRole("table")).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[2].textContent);

  it("shows last run, checks ok and next check, and puts failing scans first", async () => {
    server.use(http.get("/api/v1/admin/scans", () => HttpResponse.json([healthy, failing, paused])));
    renderTab();
    await screen.findByText("Healthy");
    expect(names()).toEqual(["Broken", "Healthy", "Resting"]);
    const broken = within(screen.getAllByRole("row")[1]);
    expect(broken.getByText("Failing")).toBeInTheDocument();
    expect(broken.getByText("20%")).toHaveClass("text-warn");
    expect(broken.getByText("1 min ago")).toBeInTheDocument();
    expect(broken.getByText("in 4 min")).toBeInTheDocument();
    expect(within(screen.getAllByRole("row")[3]).getAllByText("—")).toHaveLength(3);
  });

  it("filters to failing, watching or paused scans", async () => {
    server.use(http.get("/api/v1/admin/scans", () => HttpResponse.json([healthy, failing, paused])));
    renderTab();
    await screen.findByText("Healthy");
    const show = within(screen.getByRole("group", { name: "Show scans" }));
    await userEvent.click(show.getByRole("button", { name: "Failing (1)" }));
    expect(names()).toEqual(["Broken"]);
    await userEvent.click(show.getByRole("button", { name: "Paused" }));
    expect(names()).toEqual(["Resting"]);
    await userEvent.click(show.getByRole("button", { name: "Watching" }));
    expect(names()).toEqual(["Broken", "Healthy"]);
  });

  it("tells owners apart by id, and filters to one owner", async () => {
    const onFilterOwner = vi.fn();
    const onClearOwner = vi.fn();
    server.use(http.get("/api/v1/admin/scans", () => HttpResponse.json([healthy, failing, paused])));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(<QueryClientProvider client={qc}><AdminScansTab onFilterOwner={onFilterOwner} /></QueryClientProvider>);
    await screen.findByText("Healthy");
    await userEvent.click(screen.getAllByRole("button", { name: "Show scans for user #3" })[0]);
    expect(onFilterOwner).toHaveBeenCalledWith(3);

    rerender(<QueryClientProvider client={qc}><AdminScansTab ownerId={2} onClearOwner={onClearOwner} /></QueryClientProvider>);
    expect(names()).toEqual(["Healthy", "Resting"]);
    await userEvent.click(screen.getByRole("button", { name: "Clear the filter for user #2" }));
    expect(onClearOwner).toHaveBeenCalled();
  });

  it("shows today's auto-hold outcomes only when a scan uses auto-hold", async () => {
    server.use(
      http.get("/api/v1/admin/scans", () => HttpResponse.json([{ ...healthy, auto_book: true }])),
      http.get("/api/v1/admin/cart-summary", () => HttpResponse.json({ days: 1, added: 2, failed: 1, not_tried: 0, reasons: [{ reason: "button_disabled", count: 1 }] })),
    );
    renderTab();
    expect(await screen.findByText("2 in cart · 1 failed · 0 not tried")).toBeInTheDocument();
    expect(screen.getByText("Failed: already held or not bookable (1)")).toBeInTheDocument();
  });

  it("leaves auto-hold out when no scan uses it", async () => {
    server.use(http.get("/api/v1/admin/scans", () => HttpResponse.json([healthy])));
    renderTab();
    await screen.findByText("Healthy");
    expect(screen.queryByText(/Auto-hold today/)).not.toBeInTheDocument();
  });
});
