import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MODE_KEY, ModeProvider, OLD_LANDING_KEY, OLD_THEME_KEY, useMode } from "./ModeContext";
import { mockDevice } from "../test/device";
import { blockStorage } from "../test/storage";

function Probe() {
  const { setting, mode, setSetting } = useMode();
  return (
    <div>
      <p>setting:{setting}</p>
      <p>mode:{mode}</p>
      <button onClick={() => setSetting("day")}>pick day</button>
      <button onClick={() => setSetting("night")}>pick night</button>
      <button onClick={() => setSetting("system")}>match device</button>
    </div>
  );
}

const renderProbe = () => render(<ModeProvider><Probe /></ModeProvider>);
const htmlMode = () => document.documentElement.dataset.mode;
const shows = (setting: string, mode: string) => {
  expect(screen.getByText(`setting:${setting}`)).toBeInTheDocument();
  expect(screen.getByText(`mode:${mode}`)).toBeInTheDocument();
  expect(htmlMode()).toBe(mode);
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("resolving the mode", () => {
  it("follows a night device on a first visit, and stores nothing", () => {
    mockDevice(true);
    renderProbe();
    shows("system", "night");
    expect(localStorage.length).toBe(0);
  });

  it("follows a day device on a first visit", () => {
    mockDevice(false);
    renderProbe();
    shows("system", "day");
  });

  it("is day when the browser can't tell", () => {
    // jsdom has no matchMedia, like some embedded browsers.
    renderProbe();
    shows("system", "day");
  });

  it("follows the device live while matching it", () => {
    const device = mockDevice(false);
    renderProbe();
    device.switchTo("night");
    shows("system", "night");
    device.switchTo("day");
    shows("system", "day");
  });

  it("keeps a pick when the device switches", async () => {
    const device = mockDevice(false);
    renderProbe();
    await userEvent.click(screen.getByRole("button", { name: "pick day" }));
    device.switchTo("night");
    shows("day", "day");
  });

  it("takes data-mode off <html> when it unmounts", () => {
    mockDevice(true);
    const { unmount } = renderProbe();
    unmount();
    expect(htmlMode()).toBeUndefined();
  });

  it("needs the provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow(/ModeProvider/);
  });
});

describe("remembering a pick", () => {
  it("remembers Night across reloads", async () => {
    mockDevice(false);
    const first = renderProbe();
    await userEvent.click(screen.getByRole("button", { name: "pick night" }));
    shows("night", "night");
    expect(localStorage.getItem(MODE_KEY)).toBe("night");
    first.unmount();
    renderProbe();
    shows("night", "night");
  });

  it("Match my device forgets the pick and follows the device again, live", async () => {
    const device = mockDevice(true);
    localStorage.setItem(MODE_KEY, "day");
    renderProbe();
    shows("day", "day");
    await userEvent.click(screen.getByRole("button", { name: "match device" }));
    shows("system", "night");
    expect(localStorage.getItem(MODE_KEY)).toBeNull();
    device.switchTo("day");
    shows("system", "day");
  });

  it("ignores a stored value it doesn't know", () => {
    mockDevice(true);
    localStorage.setItem(MODE_KEY, "dusk");
    renderProbe();
    shows("system", "night");
  });
});

describe("carrying over the old settings", () => {
  it("keeps a dashboard theme that differs from the device: dark becomes night", () => {
    mockDevice(false);
    localStorage.setItem(OLD_THEME_KEY, "dark");
    renderProbe();
    shows("night", "night");
    expect(localStorage.getItem(MODE_KEY)).toBe("night");
    expect(localStorage.getItem(OLD_THEME_KEY)).toBeNull();
  });

  it("keeps a dashboard theme that differs from the device: light becomes day", () => {
    mockDevice(true);
    localStorage.setItem(OLD_THEME_KEY, "light");
    renderProbe();
    shows("day", "day");
    expect(localStorage.getItem(MODE_KEY)).toBe("day");
  });

  it("goes back to following the device when the old theme matches it", () => {
    // The old dashboard saved the device's setting on every visit, so a match
    // most likely was never a pick. The visitor sees the same mode either way.
    const device = mockDevice(true);
    localStorage.setItem(OLD_THEME_KEY, "dark");
    renderProbe();
    shows("system", "night");
    expect(localStorage.getItem(MODE_KEY)).toBeNull();
    expect(localStorage.getItem(OLD_THEME_KEY)).toBeNull();
    device.switchTo("day");
    shows("system", "day");
  });

  it("keeps the landing page's pick, even when it matches the device", () => {
    mockDevice(true);
    localStorage.setItem(OLD_LANDING_KEY, "night");
    renderProbe();
    shows("night", "night");
    expect(localStorage.getItem(MODE_KEY)).toBe("night");
    expect(localStorage.getItem(OLD_LANDING_KEY)).toBeNull();
  });

  it("prefers the landing page's pick over the old theme", () => {
    mockDevice(false);
    localStorage.setItem(OLD_LANDING_KEY, "day");
    localStorage.setItem(OLD_THEME_KEY, "dark");
    renderProbe();
    shows("day", "day");
    expect(localStorage.getItem(OLD_LANDING_KEY)).toBeNull();
    expect(localStorage.getItem(OLD_THEME_KEY)).toBeNull();
  });

  it("prefers the new setting over both old keys, and removes them", () => {
    mockDevice(false);
    localStorage.setItem(MODE_KEY, "day");
    localStorage.setItem(OLD_LANDING_KEY, "night");
    localStorage.setItem(OLD_THEME_KEY, "dark");
    renderProbe();
    shows("day", "day");
    expect(localStorage.getItem(OLD_LANDING_KEY)).toBeNull();
    expect(localStorage.getItem(OLD_THEME_KEY)).toBeNull();
  });

  it("keeps the old keys when the new one can't be written", () => {
    mockDevice(false);
    localStorage.setItem(OLD_LANDING_KEY, "night");
    blockStorage("setItem");
    renderProbe();
    shows("night", "night");
    expect(localStorage.getItem(OLD_LANDING_KEY)).toBe("night");
  });
});

describe("blocked storage", () => {
  it("follows the device and still switches for this visit", async () => {
    mockDevice(true);
    blockStorage();
    renderProbe();
    shows("system", "night");
    await userEvent.click(screen.getByRole("button", { name: "pick day" }));
    shows("day", "day");
    await userEvent.click(screen.getByRole("button", { name: "match device" }));
    shows("system", "night");
  });
});
