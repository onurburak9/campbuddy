import { describe, it, expect, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../test/server";
import { OverviewTab } from "./OverviewTab";
import type { Scan } from "../../types";

const scan = { id: 7, search_windows: [{ start_date: "2026-07-01", end_date: "2026-07-03" }] } as unknown as Scan;

const STATS = {
  sites_found: 3, in_cart: 2, total_runs: 412, success_rate: 99, hit_rate: 60,
  next_run_at: null, last_run_duration_seconds: 4.1,
};
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const result = (overrides: Record<string, unknown>) => ({
  id: 3, scan_run_id: 9, scan_id: 7, campsite_id: "A1", facility_id: "1", facility_name: "Acorn Campground",
  recreation_area_id: null, recreation_area: null, site_name: "Site 088", campsite_type: "STANDARD NONELECTRIC",
  booking_date: "2027-01-13", booking_end_date: "2027-01-14", booking_url: "https://www.recreation.gov/camping/campsites/88",
  first_seen_at: hoursAgo(2), last_seen_at: hoursAgo(0), is_available: true, cart_added: true, cart_error: null, notified: true,
  ...overrides,
});

function serve({ stats = STATS, results = [] as unknown[], runs = [] as unknown[], daily = [] as unknown[] } = {}) {
  server.use(
    http.get("/api/v1/scans/7/stats", () => HttpResponse.json(stats)),
    http.get("/api/v1/scans/7/runs", () => HttpResponse.json(runs)),
    http.get("/api/v1/scans/7/stats/daily", () => HttpResponse.json(daily)),
    http.get("/api/v1/scans/7/results", ({ request }) =>
      HttpResponse.json(new URL(request.url).searchParams.get("page") === "1" ? results : []),
    ),
    http.get("/api/v1/search/recreation-areas/coverage", () => HttpResponse.json([])),
  );
}

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => serve());

describe("OverviewTab", () => {
  it("shows checks, sites found, checks ok and what's open now", async () => {
    serve({ results: [result({}), result({ id: 4, site_name: "Site 064", is_available: false })] });
    wrap(<OverviewTab scan={scan} />);
    await waitFor(() => expect(screen.getByText("412")).toBeInTheDocument());
    for (const [label, value] of [["Checks", "412"], ["Sites found", "3"], ["Checks ok", "99%"], ["Open now", "1"]]) {
      expect(screen.getByText(label, { selector: "p" }).previousSibling).toHaveTextContent(value);
    }
    expect(screen.queryByText(/hit rate/i)).toBeNull();
  });

  it("never mentions the cart to someone without auto-hold", async () => {
    serve({ results: [result({ cart_added: true }), result({ id: 4, cart_added: false, cart_error: "timeout" })] });
    const { container } = wrap(<OverviewTab scan={scan} />);
    await screen.findByRole("link", { name: /Book on Recreation\.gov/ });
    expect(container.textContent).not.toMatch(/cart/i);
  });

  it("shows the In cart stat to an admin with auto-hold", async () => {
    wrap(<OverviewTab scan={scan} showCart />);
    await waitFor(() => expect(screen.getByText("In cart").previousSibling).toHaveTextContent("2"));
  });

  it("offers the newest open site with a booking link", async () => {
    serve({
      results: [
        result({ id: 1, site_name: "Site 012", first_seen_at: hoursAgo(5), booking_url: "https://www.recreation.gov/camping/campsites/12" }),
        result({ id: 2 }),
      ],
    });
    wrap(<OverviewTab scan={scan} />);
    const panel = await screen.findByRole("region", { name: "Open now" });
    expect(panel).toHaveTextContent("Site 088 opened 2 hr ago");
    expect(panel).toHaveTextContent("Standard nonelectric");
    expect(panel).toHaveTextContent("1 more open now");
    expect(within(panel).getByRole("link", { name: "Book on Recreation.gov →" })).toHaveAttribute(
      "href",
      "https://www.recreation.gov/camping/campsites/88",
    );
  });

  it("has no booking panel when nothing is open", async () => {
    serve({ results: [result({ is_available: false })] });
    wrap(<OverviewTab scan={scan} />);
    await waitFor(() => expect(screen.getByText("412")).toBeInTheDocument());
    expect(screen.queryByRole("region", { name: "Open now" })).toBeNull();
  });

  it("shows the last checks with when the last one ran and how long it took", async () => {
    serve({
      runs: [{ id: 9, scan_id: 7, started_at: hoursAgo(0.05), finished_at: hoursAgo(0.05), outcome: "success", sites_found: 1, error_message: null }],
    });
    wrap(<OverviewTab scan={scan} />);
    expect(await screen.findByRole("heading", { name: "Last 1 check" })).toBeInTheDocument();
    expect(screen.getByText(/checked 3 min ago · took 4s/)).toBeInTheDocument();
  });

  it("asks for the last 30 checks", async () => {
    let size: string | null = null;
    server.use(http.get("/api/v1/scans/7/runs", ({ request }) => {
      size = new URL(request.url).searchParams.get("page_size");
      return HttpResponse.json([]);
    }));
    wrap(<OverviewTab scan={scan} />);
    await waitFor(() => expect(size).toBe("30"));
  });

  it("keeps the 14-day graphs", async () => {
    serve({
      stats: { ...STATS, total_runs: 3 },
      daily: [
        { date: "2026-06-29", runs: 0, successes: 0, no_results: 0, errors: 0, new_sites: 0 },
        { date: "2026-06-30", runs: 3, successes: 1, no_results: 1, errors: 1, new_sites: 4 },
      ],
    });
    wrap(<OverviewTab scan={scan} />);
    expect(screen.getByRole("heading", { name: "Last 14 days" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("67% overall")).toBeInTheDocument());
    expect(screen.getByText("3 total")).toBeInTheDocument();
    expect(screen.getByText("4 total")).toBeInTheDocument();
  });

  it("keeps the Configuration card", () => {
    wrap(<OverviewTab scan={scan} />);
    expect(screen.getByRole("heading", { name: "Configuration" })).toBeInTheDocument();
  });
});
