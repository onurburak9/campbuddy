import { screen, within, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AreaCoverage } from "../../api/search";
import type { CoverageSelection } from "../../lib/coverage";
import type { CampgroundMapProps } from "../map/CampgroundMap";
import { server } from "../../test/server";
import { WizardMap } from "./WizardMap";

// The map draws with WebGL, which doesn't exist here: plain buttons stand in for pins.
vi.mock("../map/CampgroundMap", () => ({
  CampgroundMap: ({ campgrounds, onSelect }: CampgroundMapProps) => (
    <div data-testid="map">
      {campgrounds.map((c) => <button key={c.id} onClick={() => onSelect(c.id)}>{`pin ${c.name}`}</button>)}
    </div>
  ),
}));

const YOSEMITE: AreaCoverage = {
  rec_area_id: 2991,
  covered: [
    { id: 1, name: "Upper Pines", latitude: 37.7361, longitude: -119.5625 },
    { id: 2, name: "Wawona", latitude: 37.573, longitude: -119.665 },
    { id: 3, name: "Tuolumne Horse", latitude: null, longitude: null },
  ],
  not_monitored: [],
};
const FULL = new Map([[2991, YOSEMITE]]);

function sel(recAreaIds: number[], campgroundIds: number[] = []): CoverageSelection {
  return { recAreaIds, campgroundIds, campsites: [] };
}

function setup(selection: CoverageSelection, byArea = FULL) {
  const onPick = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = (s: CoverageSelection) => (
    <QueryClientProvider client={client}><WizardMap selection={s} byArea={byArea} onPick={onPick} /></QueryClientProvider>
  );
  const view = render(ui(selection));
  return { onPick, show: (s: CoverageSelection) => view.rerender(ui(s)) };
}

beforeEach(() => {
  server.use(
    http.get("/api/v1/search/recreation-areas/resolve", () =>
      HttpResponse.json([{ id: 2991, name: "Yosemite National Park", state: "CA", type: null }])),
  );
});

describe("WizardMap", () => {
  it("changes nothing when a pin is tapped, and says what the button would do", async () => {
    const { onPick } = setup(sel([2991]));
    expect(screen.getByRole("status")).toHaveTextContent("Watching all 3 campgrounds");
    await userEvent.click(screen.getByRole("button", { name: "pin Upper Pines" }));
    expect(onPick).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Upper PinesWatched, along with 2 others.");
  });

  it("narrows to one campground from the button", async () => {
    const { onPick } = setup(sel([2991]));
    await userEvent.click(screen.getByRole("button", { name: "pin Upper Pines" }));
    await userEvent.click(screen.getByRole("button", { name: "Watch only this one" }));
    expect(onPick).toHaveBeenCalledWith([{ id: 1, name: "Upper Pines" }]);
  });

  it("adds to the picks, keeping their names", async () => {
    const { onPick } = setup(sel([2991], [2]));
    await userEvent.click(screen.getByRole("button", { name: "pin Upper Pines" }));
    await userEvent.click(screen.getByRole("button", { name: "Watch this one too" }));
    expect(onPick).toHaveBeenCalledWith([{ id: 2, name: "Wawona" }, { id: 1, name: "Upper Pines" }]);
  });

  it("goes back to the whole area", async () => {
    const { onPick } = setup(sel([2991], [2]));
    await userEvent.click(screen.getByRole("button", { name: "Watch all 3" }));
    expect(onPick).toHaveBeenCalledWith([]);
  });

  it("links a tapped campground to Google Maps in a new tab", async () => {
    setup(sel([2991]));
    expect(screen.queryByRole("link")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "pin Upper Pines" }));
    const link = screen.getByRole("link", { name: "Upper Pines on Google Maps (opens in a new tab)" });
    expect(link).toHaveAttribute("href", "https://www.google.com/maps/search/?api=1&query=37.7361%2C-119.5625");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("forgets the tapped pin when its area goes", async () => {
    const other: AreaCoverage = { rec_area_id: 5, covered: [{ id: 6, name: "Elk", latitude: 40, longitude: -120 }, { id: 7, name: "Deer", latitude: 41, longitude: -120 }], not_monitored: [] };
    const { show } = setup(sel([2991, 5]), new Map([...FULL, [5, other]]));
    await userEvent.click(screen.getByRole("button", { name: "pin Upper Pines" }));
    show(sel([5]));
    expect(screen.getByRole("status")).toHaveTextContent("Watching all 2 campgrounds");
  });

  it("explains only the kinds of pin on the map", () => {
    const { show } = setup(sel([2991]));
    const key = () => within(screen.getByRole("list", { name: "Map key" })).getAllByRole("listitem").map((li) => li.textContent);
    expect(key()).toEqual(["Watched", "2Close together, tap to zoom in"]);
    show(sel([2991], [2]));
    expect(key()).toEqual(["Watched", "Not watched", "2Close together, tap to zoom in"]);
  });

  it("shows nothing when no campground has a location", () => {
    setup(sel([2991]), new Map([[2991, { ...YOSEMITE, covered: [YOSEMITE.covered[2]] }]]));
    expect(screen.queryByTestId("map")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });
});
