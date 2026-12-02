import { describe, it, expect, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../test/server";
import { RunHistoryTab } from "./RunHistoryTab";

const run = {
  id: 1, scan_id: 7, started_at: "2026-06-24T11:00:00Z", finished_at: "2026-06-24T11:00:08Z",
  outcome: "error", sites_found: 0, error_message: "provider timeout",
};

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("RunHistoryTab", () => {
  beforeEach(() => {
    server.use(http.get("/api/v1/scans/7/runs/count", () => HttpResponse.json({ total: 0 })));
  });

  it("hides Next and shows total pages when the last page is exactly a full page", async () => {
    const fullPage = Array.from({ length: 20 }, (_, i) => ({
      id: i + 1, scan_id: 7, started_at: "2026-06-24T11:00:00Z", finished_at: "2026-06-24T11:00:08Z",
      outcome: "success", sites_found: 0, error_message: null,
    }));
    server.use(
      http.get("/api/v1/scans/7/runs", () => HttpResponse.json(fullPage)),
      http.get("/api/v1/scans/7/runs/count", () => HttpResponse.json({ total: 20 })),
    );
    wrap(<RunHistoryTab scanId={7} />);
    await waitFor(() => expect(screen.getByText("Page 1 of 1")).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /next/i })).not.toBeInTheDocument();
  });

  it("passes started_after when a time range is selected", async () => {
    let lastUrl = "";
    server.use(http.get("/api/v1/scans/7/runs", ({ request }) => {
      lastUrl = request.url;
      return HttpResponse.json([]);
    }));
    wrap(<RunHistoryTab scanId={7} />);
    await waitFor(() => expect(lastUrl).toContain("/scans/7/runs"));
    // pick "Last 7 days" from the range select
    const selects = screen.getAllByRole("combobox");
    await userEvent.selectOptions(selects[0], "7d");
    await waitFor(() => expect(lastUrl).toContain("started_after="));
  });

  it("says the scan hasn't run yet when nothing is filtered and there are no runs", async () => {
    server.use(http.get("/api/v1/scans/7/runs", () => HttpResponse.json([])));
    const { container } = wrap(<RunHistoryTab scanId={7} />);
    await screen.findByRole("heading", { name: "No runs yet." });
    expect(container.querySelector('img[src="/illustrations/runs-day.png"]')).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show all runs" })).not.toBeInTheDocument();
  });

  it("blames the filters when they empty the list, and Show all runs clears them", async () => {
    const urls: string[] = [];
    server.use(http.get("/api/v1/scans/7/runs", ({ request }) => {
      urls.push(request.url);
      return HttpResponse.json([]);
    }));
    wrap(<RunHistoryTab scanId={7} />);
    await screen.findByRole("heading", { name: "No runs yet." });
    await userEvent.selectOptions(screen.getAllByRole("combobox")[0], "7d");
    await userEvent.click(screen.getByRole("switch", { name: /found sites only/i }));
    await screen.findByRole("heading", { name: "No runs in this range." });
    expect(screen.getByText(/pick a wider range, or turn off found sites only/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Show all runs" }));
    await screen.findByRole("heading", { name: "No runs yet." });
    const last = new URL(urls[urls.length - 1]);
    expect(last.searchParams.get("started_after")).toBeNull();
    expect(last.searchParams.get("outcome")).toBeNull();
    expect(screen.getAllByRole("combobox")[0]).toHaveValue("all");
  });

  it("renders a run row with outcome and expandable error", async () => {
    server.use(http.get("/api/v1/scans/7/runs", () => HttpResponse.json([run])));
    wrap(<RunHistoryTab scanId={7} />);
    await waitFor(() => expect(screen.getByText(/error/i)).toBeInTheDocument());
    expect(screen.getByText(/provider timeout/i)).toBeInTheDocument();
  });

  it("does not refetch in a loop when a time range is selected", async () => {
    let calls = 0;
    server.use(http.get("/api/v1/scans/7/runs", () => {
      calls += 1;
      return HttpResponse.json([
        { id: 1, scan_id: 7, started_at: "2026-06-30T11:00:00Z", finished_at: "2026-06-30T11:00:05Z", outcome: "success", sites_found: 1, error_message: null },
      ]);
    }));
    wrap(<RunHistoryTab scanId={7} />);
    // select "Last 7 days" from the range select (first combobox)
    const selects = screen.getAllByRole("combobox");
    await userEvent.selectOptions(selects[0], "7d");
    // wait until settled (a run row appears — not stuck on spinner)
    await waitFor(() => expect(screen.getByText(/Success/)).toBeInTheDocument());
    const after = calls;
    await new Promise((r) => setTimeout(r, 150));
    expect(calls).toBe(after); // no further refetching → loop is gone
  });

  it("expands a run to show its discovered sites", async () => {
    server.use(
      http.get("/api/v1/scans/7/runs", () => HttpResponse.json([
        { id: 9, scan_id: 7, started_at: "2026-06-30T11:00:00Z", finished_at: "2026-06-30T11:00:03Z", outcome: "success", sites_found: 1, error_message: null },
      ])),
      http.get("/api/v1/scans/7/runs/9/results", () => HttpResponse.json([
        { id: 3, scan_run_id: 9, scan_id: 7, campsite_id: "A1", facility_name: "Upper Pines", site_name: "Site 42", campsite_type: "TENT", booking_date: "2026-07-01", booking_end_date: "2026-07-03", booking_url: "https://x", first_seen_at: "2026-06-30T11:00:00Z", last_seen_at: "2026-06-30T11:00:00Z", is_available: true, cart_added: false, notified: true },
      ])),
    );
    wrap(<RunHistoryTab scanId={7} />);
    await waitFor(() => expect(screen.getByText(/Success/)).toBeInTheDocument());
    await userEvent.click(screen.getByText(/Success/));
    await waitFor(() => expect(screen.getByText(/Site 42/)).toBeInTheDocument());
    expect(screen.getByText(/first discovered in this run/i)).toBeInTheDocument();
  });
});
