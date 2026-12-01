import type { ReactNode } from "react";
import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { server } from "../../test/server";
import { AdminScanDetailPanel } from "./AdminScanDetailPanel";

vi.mock("../../api/search", () => ({
  search: {
    resolveRecreationAreas: vi.fn().mockResolvedValue([]),
    resolveCampgrounds: vi.fn().mockResolvedValue([]),
    resolveCampsites: vi.fn().mockResolvedValue([]),
    coverage: vi.fn().mockResolvedValue([]),
  },
}));

function wrap(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const DETAIL = {
  id: 9, user_id: 3, user_email: "owner@example.com", provider: "RecreationDotGov",
  name: "Yosemite trip", status: "active", polling_interval: 300,
  rec_area_ids: [2991], campground_ids: null, campsite_ids: null,
  search_windows: [{ start_date: "2026-12-03", end_date: "2026-12-05", expired: false }],
  nights: 2, days_of_week: null, weekends_only: false, notify_via_email: true,
  notify_via_telegram: false, notify_on_new_only: true, created_at: "2026-06-01T00:00:00Z",
};

const NO_GRAFANA = { grafana_url: null, grafana_logs_datasource_uid: "grafanacloud-logs", grafana_logs_container: "campbuddy-app-1" };

beforeEach(() => {
  server.use(http.get("/api/v1/admin/config", () => HttpResponse.json(NO_GRAFANA)));
});

describe("AdminScanDetailPanel", () => {
  it("shows the scan configuration once loaded", async () => {
    server.use(
      http.get("/api/v1/admin/scans/9", () => HttpResponse.json(DETAIL)),
      http.get("/api/v1/admin/scans/9/runs", () => HttpResponse.json([])),
    );
    wrap(<AdminScanDetailPanel scanId={9} />);
    expect(await screen.findByText("Configuration")).toBeInTheDocument();
    expect(screen.getByText("RecreationDotGov")).toBeInTheDocument();
  });

  it("shows recent runs with outcome, sites found, and duration", async () => {
    server.use(
      http.get("/api/v1/admin/scans/9", () => HttpResponse.json(DETAIL)),
      http.get("/api/v1/admin/scans/9/runs", () => HttpResponse.json([
        {
          id: 101, scan_id: 9, started_at: "2026-09-13T10:00:00Z",
          finished_at: "2026-09-13T10:00:05Z", outcome: "success", sites_found: 2, error_message: null,
        },
      ])),
    );
    wrap(<AdminScanDetailPanel scanId={9} />);
    expect(await screen.findByText("Success")).toBeInTheDocument();
    expect(screen.getByText("2 sites")).toBeInTheDocument();
  });

  it("notes that older runs may exist when the recent-runs page is full", async () => {
    const runs = Array.from({ length: 10 }, (_, i) => ({
      id: i, scan_id: 9, started_at: "2026-09-13T10:00:00Z",
      finished_at: "2026-09-13T10:00:05Z", outcome: "success", sites_found: 0, error_message: null,
    }));
    server.use(
      http.get("/api/v1/admin/scans/9", () => HttpResponse.json(DETAIL)),
      http.get("/api/v1/admin/scans/9/runs", () => HttpResponse.json(runs)),
    );
    wrap(<AdminScanDetailPanel scanId={9} />);
    expect(await screen.findByText(/showing the 10 most recent runs/i)).toBeInTheDocument();
  });

  it("shows a message when there are no runs yet", async () => {
    server.use(
      http.get("/api/v1/admin/scans/9", () => HttpResponse.json(DETAIL)),
      http.get("/api/v1/admin/scans/9/runs", () => HttpResponse.json([])),
    );
    wrap(<AdminScanDetailPanel scanId={9} />);
    await waitFor(() => expect(screen.getByText("No runs yet.")).toBeInTheDocument());
  });

  it("shows an error state when the detail fetch fails", async () => {
    server.use(http.get("/api/v1/admin/scans/9", () => new HttpResponse(null, { status: 500 })));
    wrap(<AdminScanDetailPanel scanId={9} />);
    expect(await screen.findByText("Failed to load scan detail.")).toBeInTheDocument();
  });
});

describe("AdminScanDetailPanel, results, alerts and logs", () => {
  const RESULT = {
    id: 5, scan_run_id: 101, scan_id: 9, campsite_id: "1", facility_id: null, facility_name: "Upper Pines",
    recreation_area_id: null, recreation_area: null, site_name: "Site 042", campsite_type: "STANDARD NONELECTRIC",
    booking_date: "2026-12-03", booking_end_date: "2026-12-05", booking_url: "https://x", first_seen_at: "2026-09-13T10:00:00Z",
    last_seen_at: "2026-09-13T10:00:00Z", is_available: true, cart_added: true, cart_error: null, notified: true,
    notified_at: "2026-09-13T10:01:00Z",
  };
  const RUN = { id: 101, scan_id: 9, started_at: "2026-09-13T10:00:00Z", finished_at: "2026-09-13T10:00:05Z", outcome: "success", sites_found: 1, error_message: null };

  it("loads results only when the Results tab opens, with cart states for admins", async () => {
    let fetched = 0;
    server.use(
      http.get("/api/v1/admin/scans/9", () => HttpResponse.json(DETAIL)),
      http.get("/api/v1/admin/scans/9/runs", () => HttpResponse.json([])),
      http.get("/api/v1/admin/scans/9/results", () => { fetched += 1; return HttpResponse.json([RESULT]); }),
    );
    wrap(<AdminScanDetailPanel scanId={9} />);
    await screen.findByText("Configuration");
    expect(fetched).toBe(0);
    await userEvent.click(screen.getByRole("tab", { name: "Results" }));
    expect(await screen.findByText("Site 042")).toBeInTheDocument();
    expect(screen.getByText("In cart")).toBeInTheDocument();
    expect(fetched).toBe(1);
  });

  it("lists the alerts sent, newest first, and says how the scan alerts today", async () => {
    server.use(
      http.get("/api/v1/admin/scans/9", () => HttpResponse.json(DETAIL)),
      http.get("/api/v1/admin/scans/9/runs", () => HttpResponse.json([])),
      http.get("/api/v1/admin/scans/9/alerts", () => HttpResponse.json([RESULT])),
    );
    wrap(<AdminScanDetailPanel scanId={9} />);
    await userEvent.click(await screen.findByRole("tab", { name: "Alerts" }));
    expect(await screen.findByText("Site 042")).toBeInTheDocument();
    expect(screen.getByText(/^sent /)).toHaveClass("font-code");
    expect(screen.getByText(/This scan alerts by email today/)).toBeInTheDocument();
  });

  it("hides the Grafana links until Grafana is set up", async () => {
    server.use(
      http.get("/api/v1/admin/scans/9", () => HttpResponse.json(DETAIL)),
      http.get("/api/v1/admin/scans/9/runs", () => HttpResponse.json([RUN])),
    );
    wrap(<AdminScanDetailPanel scanId={9} />);
    await screen.findByText("Success");
    expect(screen.queryByRole("link", { name: /logs/i })).not.toBeInTheDocument();
  });

  it("links the scan and each run to their logs in Grafana", async () => {
    server.use(
      http.get("/api/v1/admin/config", () => HttpResponse.json({ ...NO_GRAFANA, grafana_url: "https://example.grafana.net" })),
      http.get("/api/v1/admin/scans/9", () => HttpResponse.json(DETAIL)),
      http.get("/api/v1/admin/scans/9/runs", () => HttpResponse.json([RUN])),
    );
    wrap(<AdminScanDetailPanel scanId={9} />);
    const scanLogs = await screen.findByRole("link", { name: "Logs in Grafana →" });
    expect(scanLogs.getAttribute("href")).toMatch(/^https:\/\/example\.grafana\.net\/explore\?/);
    expect(decodeURIComponent(scanLogs.getAttribute("href")!)).toContain("(id=)?9\\\\b");
    expect(await screen.findByRole("link", { name: "Logs" })).toHaveAttribute("target", "_blank");
  });

  it("sums up auto-hold for a scan that uses it", async () => {
    server.use(
      http.get("/api/v1/admin/scans/9", () => HttpResponse.json({ ...DETAIL, auto_book: true })),
      http.get("/api/v1/admin/scans/9/runs", () => HttpResponse.json([])),
      http.get("/api/v1/admin/scans/9/cart-summary", () => HttpResponse.json({ days: 7, added: 1, failed: 0, not_tried: 3, reasons: [] })),
    );
    wrap(<AdminScanDetailPanel scanId={9} />);
    expect(await screen.findByText("1 in cart · 0 failed · 3 not tried")).toBeInTheDocument();
  });
});
