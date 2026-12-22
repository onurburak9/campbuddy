import type { ReactNode } from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConfigCard } from "./ConfigCard";
import { search } from "../../api/search";
import type { Scan } from "../../types";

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

const scan: Scan = {
  id: 5, user_id: 1, provider: "RecreationDotGov", name: "Trip", status: "active",
  polling_interval: 600, rec_area_ids: null, campground_ids: [10357105, 10357111],
  campsite_ids: null, search_windows: [{ start_date: "2026-07-03", end_date: "2026-07-05", expired: false }],
  nights: 2, days_of_week: [4, 5], weekends_only: false, equipment_types: null, notify_via_email: true,
  notify_via_telegram: false, notify_on_new_only: true, auto_book: false, created_at: "2026-06-01T00:00:00Z", last_run_at: null,
};

const scanWithAllIds: Scan = {
  ...scan,
  rec_area_ids: [2931],
  campground_ids: [10357105],
  campsite_ids: [42],
};

describe("ConfigCard", () => {
  it("renders the scan configuration", () => {
    wrap(<ConfigCard scan={scan} />);
    expect(screen.getByText("Configuration")).toBeInTheDocument();
    expect(screen.getByText("RecreationDotGov")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "#10357105" })).toHaveAttribute(
      "href",
      "https://www.recreation.gov/camping/campgrounds/10357105",
    );
    expect(screen.getByRole("link", { name: "#10357111" })).toHaveAttribute(
      "href",
      "https://www.recreation.gov/camping/campgrounds/10357111",
    );
    expect(screen.getByText(/10 min/)).toBeInTheDocument();     // polling
    expect(screen.getByText(/Email/)).toBeInTheDocument();      // notifications
    expect(screen.getByText("Fri")).toBeInTheDocument();        // day-of-week chip
  });

  it("shows Any when no equipment types are set", () => {
    wrap(<ConfigCard scan={scan} />);
    expect(screen.getByText("Equipment").nextSibling).toHaveTextContent("Any");
  });

  it("shows the site preferences, or Any", () => {
    const { unmount } = wrap(<ConfigCard scan={scan} />);
    expect(screen.getByText("Site").nextSibling).toHaveTextContent("Any");
    unmount();
    wrap(<ConfigCard scan={{ ...scan, site_preferences: { water: "nice", shade: "must" } }} />);
    expect(screen.getByText("Site").nextSibling).toHaveTextContent("Shade (must-have), Water nearby");
  });

  it("shows equipment type labels when set", () => {
    wrap(<ConfigCard scan={{ ...scan, equipment_types: ["tent", "horse"] }} />);
    expect(screen.getByText("Tent, Horse camping")).toBeInTheDocument();
  });

  it("renders em-dash for null/empty ID lists", () => {
    wrap(<ConfigCard scan={scan} />);
    // rec_area_ids and campsite_ids are null in the default fixture — expect "—" placeholders
    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBeGreaterThanOrEqual(2);
  });

  it("renders clickable links for rec_area_ids, campground_ids, and campsite_ids, falling back to #<id> when unresolved", () => {
    wrap(<ConfigCard scan={scanWithAllIds} />);
    expect(screen.getByRole("link", { name: "#2931" })).toHaveAttribute(
      "href",
      "https://www.recreation.gov/gateways/2931",
    );
    expect(screen.getByRole("link", { name: "#10357105" })).toHaveAttribute(
      "href",
      "https://www.recreation.gov/camping/campgrounds/10357105",
    );
    expect(screen.getByRole("link", { name: "#42" })).toHaveAttribute(
      "href",
      "https://www.recreation.gov/camping/campsites/42",
    );
  });

  it("renders resolved names as link text once the resolve API returns them, keeping the ID as a tooltip", async () => {
    vi.mocked(search.resolveRecreationAreas).mockResolvedValueOnce([
      { id: 2931, name: "Yosemite National Park", state: "CA", type: "Park" },
    ]);
    vi.mocked(search.resolveCampgrounds).mockResolvedValueOnce([
      { id: 10357105, name: "Upper Pines", recreation_area: "Yosemite National Park", recreation_area_id: 2931 },
    ]);
    vi.mocked(search.resolveCampsites).mockResolvedValueOnce([
      { id: 42, name: "Site 042", loop: "A", campground_id: 10357105 },
    ]);

    wrap(<ConfigCard scan={scanWithAllIds} />);

    const areaLink = await waitFor(() => screen.getByRole("link", { name: "Yosemite National Park" }));
    expect(areaLink).toHaveAttribute("href", "https://www.recreation.gov/gateways/2931");
    expect(areaLink).toHaveAttribute("title", "ID 2931");

    const campgroundLink = await waitFor(() => screen.getByRole("link", { name: "Upper Pines" }));
    expect(campgroundLink).toHaveAttribute("href", "https://www.recreation.gov/camping/campgrounds/10357105");
    expect(campgroundLink).toHaveAttribute("title", "ID 10357105");

    const campsiteLink = await waitFor(() => screen.getByRole("link", { name: "Site 042" }));
    expect(campsiteLink).toHaveAttribute("href", "https://www.recreation.gov/camping/campsites/42");
    expect(campsiteLink).toHaveAttribute("title", "ID 42");

    // Raw IDs should no longer appear as link text once names are resolved.
    expect(screen.queryByRole("link", { name: "#2931" })).not.toBeInTheDocument();
  });

  it("says how many campgrounds the scan polls", () => {
    wrap(<ConfigCard scan={scan} />);
    expect(screen.getByTestId("config-coverage")).toHaveTextContent("Polls 2 campgrounds");
  });

  it("counts an area-only scan from its coverage and notes it on the area", async () => {
    vi.mocked(search.coverage).mockResolvedValueOnce([{
      rec_area_id: 2931,
      covered: [{ id: 1, name: "A" }, { id: 2, name: "B" }, { id: 3, name: "C" }],
      not_monitored: [],
    }]);
    wrap(<ConfigCard scan={{ ...scan, rec_area_ids: [2931], campground_ids: null }} />);
    await waitFor(() => expect(screen.getByTestId("config-coverage")).toHaveTextContent("Polls 3 campgrounds"));
    expect(screen.getByText("(3 covered)")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("flags an area and a campground that a campsite pick drops", async () => {
    vi.mocked(search.coverage).mockResolvedValueOnce([{
      rec_area_id: 2931, covered: [{ id: 999, name: "Elsewhere" }], not_monitored: [],
    }]);
    vi.mocked(search.resolveCampsites).mockResolvedValueOnce([
      { id: 42, name: "Site 1", loop: "A", campground_id: 10357111 },
    ]);
    wrap(<ConfigCard scan={scanWithAllIds} />);
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Part of this scan isn't scanned"));
    expect(screen.getByTestId("config-coverage")).toHaveTextContent("Polls 1 campsite");
    expect(screen.getAllByText("(not scanned)")).toHaveLength(2);
  });

  it("visually distinguishes expired search windows from active ones", () => {
    const scanWithExpiredWindow: Scan = {
      ...scan,
      search_windows: [
        { start_date: "2026-01-03", end_date: "2026-01-05", expired: true },
        { start_date: "2026-12-03", end_date: "2026-12-05", expired: false },
      ],
    };
    wrap(<ConfigCard scan={scanWithExpiredWindow} />);
    const expiredChip = screen.getByText("Jan 3 – Jan 5").closest("span");
    const activeChip = screen.getByText("Dec 3 – Dec 5").closest("span");
    expect(expiredChip).toHaveClass("line-through");
    expect(activeChip).not.toHaveClass("line-through");
    expect(screen.getByText("expired")).toBeInTheDocument();
  });

  it("interprets the window, nights and weekend filter instead of only listing them raw", () => {
    const monthScan: Scan = {
      ...scan,
      search_windows: [{ start_date: "2026-10-01", end_date: "2026-11-01", expired: false }],
      nights: 2,
      days_of_week: null,
      weekends_only: true,
    };
    wrap(<ConfigCard scan={monthScan} />);

    const summary = screen.getByTestId("config-search-summary");
    expect(summary).toHaveTextContent("Any 2 nights over a Fri–Sun weekend, between Oct 1 and Oct 31, 2026");
    // Nov 1 is only the exclusive range bound, never a date the user searches.
    expect(summary).not.toHaveTextContent("Nov");
  });
});
