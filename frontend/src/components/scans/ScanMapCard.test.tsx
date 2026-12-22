import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CampgroundMapProps } from "../map/CampgroundMap";
import { server } from "../../test/server";
import type { Scan, ScanResult } from "../../types";
import { ScanMapCard } from "./ScanMapCard";

vi.mock("../map/CampgroundMap", () => ({
  CampgroundMap: ({ campgrounds, onSelect, openCounts }: CampgroundMapProps) => (
    <div data-testid="map">
      {campgrounds.map((c) => (
        <button key={c.id} onClick={() => onSelect(c.id)}>{`pin ${c.name} ${openCounts?.get(c.id) ?? 0}`}</button>
      ))}
    </div>
  ),
}));

const scan = { id: 22, rec_area_ids: [2991], campground_ids: null, campsite_ids: null } as unknown as Scan;
const COVERAGE = [{
  rec_area_id: 2991,
  covered: [
    { id: 232447, name: "Upper Pines", latitude: 37.7361, longitude: -119.5625 },
    { id: 232446, name: "Wawona", latitude: 37.573, longitude: -119.665 },
  ],
  not_monitored: [{ id: 9, name: "Dardanelle", reason: "not_reservable", latitude: 38.3, longitude: -119.8 }],
}];
const result = (o: Partial<ScanResult>): ScanResult => ({
  id: 1, scan_run_id: 1, scan_id: 22, campsite_id: "1001", facility_id: "232447", facility_name: "Upper Pines",
  recreation_area_id: "2991", recreation_area: "Yosemite", site_name: "Site 1", campsite_type: "STANDARD",
  booking_date: "2027-01-10", booking_end_date: "2027-01-11", booking_url: "https://x",
  first_seen_at: "2026-12-22T10:00:00Z", last_seen_at: "2026-12-22T10:00:00Z",
  is_available: true, cart_added: false, notified: true, ...o,
});

function show(results: ScanResult[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter><ScanMapCard scan={scan} results={results} /></MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  server.use(
    http.get("/api/v1/search/recreation-areas/coverage", () => HttpResponse.json(COVERAGE)),
    http.get("/api/v1/search/recreation-areas/resolve", () => HttpResponse.json([{ id: 2991, name: "Yosemite National Park" }])),
  );
});

describe("ScanMapCard", () => {
  it("shows only what the scan watches, with open sites per campground", async () => {
    show([result({}), result({ id: 2, campsite_id: "1002" }), result({ id: 3, campsite_id: "1003", is_available: false })]);
    expect(await screen.findByRole("button", { name: "pin Upper Pines 2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "pin Wawona 0" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Dardanelle/ })).toBeNull();
  });

  it("starts on the campground with the newest open site, linking to its results", async () => {
    show([
      result({}),
      result({ id: 2, campsite_id: "2001", facility_id: "232446", facility_name: "Wawona", first_seen_at: "2026-12-22T12:00:00Z" }),
    ]);
    expect(await screen.findByRole("status")).toHaveTextContent("Wawona1 site open now");
    expect(screen.getByRole("link", { name: "See open sites" })).toHaveAttribute("href", "/scans/22/results?campground=232446");
    expect(screen.getByRole("link", { name: /Wawona on Google Maps/ })).toHaveAttribute("target", "_blank");
  });

  it("keys no open pin when the only open site is at a campground it no longer watches", async () => {
    show([result({ facility_id: "555", facility_name: "Old Pick" })]);
    expect(await screen.findByRole("status")).toHaveTextContent("Nothing open right now.");
    expect(screen.queryByText("Open now: the number is open sites")).toBeNull();
  });

  it("says nothing is open, and offers no link, when nothing is", async () => {
    show([result({ is_available: false })]);
    expect(await screen.findByRole("status")).toHaveTextContent("Watching 2 campgroundsNothing open right now.");
    expect(screen.queryByRole("link", { name: "See open sites" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "pin Wawona 0" }));
    expect(screen.getByRole("status")).toHaveTextContent("WawonaNothing open right now.");
  });

  it("shows no card when no campground has a location", async () => {
    server.use(http.get("/api/v1/search/recreation-areas/coverage", () =>
      HttpResponse.json([{ ...COVERAGE[0], covered: [{ id: 1, name: "X", latitude: null, longitude: null }] }])));
    const { container } = show([]);
    await new Promise((r) => setTimeout(r, 50));
    expect(container).toBeEmptyDOMElement();
  });
});
