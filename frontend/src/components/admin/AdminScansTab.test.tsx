import { describe, it, expect, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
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
    expect(screen.getByText("Watching")).toBeInTheDocument();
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
