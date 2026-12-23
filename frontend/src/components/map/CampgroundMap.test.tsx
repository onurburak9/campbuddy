import { useState } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ModeProvider, useMode } from "../../contexts/ModeContext";
import type { MapCampground } from "../../lib/scanMap";
import { CampgroundMap } from "./CampgroundMap";

// WebGL doesn't exist here, so the map library is a stand-in that places pins
// at lng/lat * 1000 pixels and records what it was asked to do.
const lib = vi.hoisted(() => ({
  zoom: 9,
  broken: false,
  maps: [] as { fitBounds: ReturnType<typeof vi.fn>; setStyle: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn>;
    options: Record<string, unknown>; touchZoomRotate: { disableRotation: ReturnType<typeof vi.fn> } }[],
}));

vi.mock("maplibre-gl/dist/maplibre-gl.css", () => ({}));
vi.mock("maplibre-gl", () => {
  class FakeMap {
    fitBounds = vi.fn();
    setStyle = vi.fn();
    remove = vi.fn();
    addControl = vi.fn();
    on = vi.fn();
    options: Record<string, unknown>;
    touchZoomRotate = { disableRotation: vi.fn() };
    constructor(options: Record<string, unknown>) {
      this.options = options;
      if (lib.broken) throw new Error("no WebGL");
      lib.maps.push(this);
    }
    project([lng, lat]: [number, number]) { return { x: lng * 1000, y: lat * 1000 }; }
    getZoom() { return lib.zoom; }
  }
  class FakeMarker {
    element: HTMLElement;
    constructor({ element }: { element: HTMLElement }) { this.element = element; }
    setLngLat() { return this; }
    addTo() { document.body.appendChild(this.element); return this; }
    remove() { this.element.remove(); }
  }
  class NavigationControl {}
  return { Map: FakeMap, Marker: FakeMarker, NavigationControl };
});

const cg = (id: number, name: string, at: [number, number] | null, kind: MapCampground["kind"] = "watched"): MapCampground => ({
  id, name, kind, latitude: at?.[0] ?? null, longitude: at?.[1] ?? null,
});
const UPPER = cg(1, "Upper Pines", [37.7361, -119.5625]);
const LOWER = cg(4, "Lower Pines", [37.7361, -119.5626]); // on top of Upper Pines
const WAWONA = cg(2, "Wawona", [37.573, -119.665], "available");
const HORSE = cg(3, "Tuolumne Horse", null);

beforeEach(() => {
  lib.zoom = 9;
  lib.broken = false;
  lib.maps.length = 0;
});

describe("CampgroundMap", () => {
  it("draws a named button per campground and reports the one tapped", async () => {
    const onSelect = vi.fn();
    render(<CampgroundMap campgrounds={[UPPER, WAWONA]} selectedId={null} onSelect={onSelect} />);
    await userEvent.click(await screen.findByRole("button", { name: "Upper Pines, watched" }));
    expect(onSelect).toHaveBeenCalledWith(1);
    expect(screen.getByRole("button", { name: "Wawona, not watched" })).toBeInTheDocument();
  });

  it("keeps the map flat and facing north, since there is no button to undo a twist", async () => {
    render(<CampgroundMap campgrounds={[UPPER, WAWONA]} selectedId={null} onSelect={() => {}} />);
    await screen.findByRole("button", { name: /Upper Pines/ });
    expect(lib.maps[0].options).toMatchObject({ dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0 });
    expect(lib.maps[0].touchZoomRotate.disableRotation).toHaveBeenCalled();
  });

  it("shows which pin is selected", async () => {
    render(<CampgroundMap campgrounds={[UPPER, WAWONA]} selectedId={2} onSelect={vi.fn()} />);
    expect(await screen.findByRole("button", { name: /Wawona/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /Upper Pines/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("shows how many sites are open when given counts", async () => {
    render(<CampgroundMap campgrounds={[UPPER]} selectedId={null} onSelect={vi.fn()} openCounts={new Map([[1, 3]])} />);
    expect(await screen.findByRole("button", { name: "Upper Pines, 3 sites open" })).toHaveTextContent("3");
  });

  it("lists campgrounds without a location, and they can be picked there", async () => {
    const onSelect = vi.fn();
    render(<CampgroundMap campgrounds={[UPPER, HORSE]} selectedId={null} onSelect={onSelect} />);
    const list = screen.getByText(/No location from Recreation.gov:/);
    await userEvent.click(within(list).getByRole("button", { name: "Tuolumne Horse" }));
    expect(onSelect).toHaveBeenCalledWith(3);
  });

  it("shows no map when nothing has a location", () => {
    const { container } = render(<CampgroundMap campgrounds={[HORSE]} selectedId={null} onSelect={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
    expect(lib.maps).toHaveLength(0);
  });

  it("zooms in on a joined pin instead of picking one", async () => {
    const onSelect = vi.fn();
    render(<CampgroundMap campgrounds={[UPPER, LOWER]} selectedId={null} onSelect={onSelect} />);
    await userEvent.click(await screen.findByRole("button", { name: "2 campgrounds, 2 watched. Zoom in" }));
    expect(lib.maps[0].fitBounds).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("lists what's under a joined pin once it can't zoom further", async () => {
    lib.zoom = 14;
    const onSelect = vi.fn();
    render(<CampgroundMap campgrounds={[UPPER, LOWER]} selectedId={null} onSelect={onSelect} />);
    await userEvent.click(await screen.findByRole("button", { name: /2 campgrounds/ }));
    await userEvent.click(within(screen.getByText(/At this spot:/)).getByRole("button", { name: "Lower Pines" }));
    expect(onSelect).toHaveBeenCalledWith(4);
  });

  it("refits when the campgrounds change, not when the selection or a state does", async () => {
    const props = { onSelect: vi.fn() };
    const { rerender } = render(<CampgroundMap {...props} campgrounds={[UPPER]} selectedId={null} />);
    await screen.findByRole("button", { name: /Upper Pines/ });
    rerender(<CampgroundMap {...props} campgrounds={[{ ...UPPER, kind: "available" }]} selectedId={1} />);
    expect(lib.maps[0].fitBounds).not.toHaveBeenCalled();
    rerender(<CampgroundMap {...props} campgrounds={[UPPER, WAWONA]} selectedId={1} />);
    expect(lib.maps[0].fitBounds).toHaveBeenCalledTimes(1);
    expect(lib.maps).toHaveLength(1);
  });

  it("recolors for night without starting over, and keeps the selection", async () => {
    function Harness() {
      const { setSetting } = useMode();
      const [selected, setSelected] = useState<number | null>(null);
      return (
        <>
          <button onClick={() => setSetting("night")}>go night</button>
          <CampgroundMap campgrounds={[UPPER]} selectedId={selected} onSelect={setSelected} />
        </>
      );
    }
    render(<ModeProvider><Harness /></ModeProvider>);
    await userEvent.click(await screen.findByRole("button", { name: /Upper Pines/ }));
    await userEvent.click(screen.getByRole("button", { name: "go night" }));
    await waitFor(() => expect(lib.maps[0].setStyle).toHaveBeenCalledTimes(1));
    expect(lib.maps).toHaveLength(1);
    expect(screen.getByRole("button", { name: /Upper Pines/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("says so when the map can't start, and still lists what has no location", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    lib.broken = true;
    render(<CampgroundMap campgrounds={[UPPER, HORSE]} selectedId={null} onSelect={vi.fn()} />);
    expect(await screen.findByText("The map couldn't load. Everything else here still works.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tuolumne Horse" })).toBeInTheDocument();
    quiet.mockRestore();
  });

  it("cleans up", async () => {
    const { unmount } = render(<CampgroundMap campgrounds={[UPPER]} selectedId={null} onSelect={vi.fn()} />);
    await screen.findByRole("button", { name: /Upper Pines/ });
    act(() => unmount());
    expect(lib.maps[0].remove).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Upper Pines/ })).toBeNull();
  });
});
