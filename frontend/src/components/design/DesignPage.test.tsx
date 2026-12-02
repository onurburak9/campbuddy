import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// Signed out, so the only Dashboard link is the top bar sample's. Signed-in nav: LandingNav.test.
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ isAuthenticated: false, isLoading: false }) }));

import { DesignPage } from "./DesignPage";
import { TOKEN_GROUPS } from "../../styles/tokens";
import { ILLUSTRATIONS } from "../ui/illustrationSet";
import { MODE_KEY, ModeProvider } from "../../contexts/ModeContext";
import { mockDevice } from "../../test/device";

function renderAt(path = "/design") {
  return render(
    <ModeProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/design" element={<DesignPage />} />
        </Routes>
      </MemoryRouter>
    </ModeProvider>
  );
}

const pageMode = () => document.documentElement.dataset.mode;

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("DesignPage", () => {
  it("renders the rules page with every section", () => {
    renderAt();
    expect(screen.getByRole("heading", { level: 1, name: "A quiet evening at camp." })).toBeInTheDocument();
    for (const title of ["Mode", "Colors", "Type", "Primitives", "Top bar on public pages", "Icons and illustrations", "Rules"]) {
      expect(screen.getByRole("heading", { level: 2, name: title })).toBeInTheDocument();
    }
  });

  it("shows colors and primitives once in each mode", () => {
    renderAt();
    for (const mode of ["day", "night"]) {
      const panels = screen.getAllByTestId(`design-${mode}`);
      expect(panels).toHaveLength(2);
      panels.forEach((p) => expect(p).toHaveAttribute("data-mode", mode));
    }
  });

  it("shows every token in both modes", () => {
    renderAt();
    for (const mode of ["day", "night"]) {
      const colors = screen.getAllByTestId(`design-${mode}`)[0];
      for (const g of TOKEN_GROUPS) for (const t of g.tokens) expect(within(colors).getByText(t.name)).toBeInTheDocument();
    }
  });

  it("renders every primitive in both modes", () => {
    renderAt();
    for (const mode of ["day", "night"]) {
      const primitives = within(screen.getAllByTestId(`design-${mode}`)[1]);
      for (const name of ["Start watching", "Edit scan", "Cancel", "Delete"]) expect(primitives.getByRole("button", { name })).toBeInTheDocument();
      for (const word of ["Watching", "Notified", "Paused", "Check failed"]) expect(primitives.getByText(word)).toBeInTheDocument();
      expect(primitives.getByRole("tablist")).toBeInTheDocument();
      expect(primitives.getByRole("switch", { name: "Email alerts" })).toBeInTheDocument();
      expect(primitives.getByRole("group", { name: /Equipment/ })).toBeInTheDocument();
      expect(primitives.getByRole("textbox", { name: "Email" })).toBeInTheDocument();
      expect(primitives.getByRole("combobox", { name: "Nights" })).toBeInTheDocument();
      expect(primitives.getByRole("textbox", { name: "Telegram chat id" })).toHaveAttribute("aria-invalid", "true");
      for (const icon of ["TentGlyph", "SunIcon", "MoonIcon"]) expect(primitives.getByText(icon)).toBeInTheDocument();
    }
  });

  it("its mode switch is the site-wide one: it follows the device until someone picks", async () => {
    mockDevice(true);
    renderAt();
    expect(pageMode()).toBe("night");
    const mode = screen.getByRole("group", { name: "Mode" });
    expect(within(mode).getByRole("button", { name: "Match my device" })).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(within(mode).getByRole("button", { name: "Day" }));
    expect(pageMode()).toBe("day");
    expect(localStorage.getItem(MODE_KEY)).toBe("day");
    await userEvent.click(within(mode).getByRole("button", { name: "Match my device" }));
    expect(pageMode()).toBe("night");
    expect(localStorage.getItem(MODE_KEY)).toBeNull();
  });

  it("the top bar samples use the real Day/Night switch", async () => {
    mockDevice(false);
    renderAt();
    const sample = screen.getByRole("group", { name: "Day or night, logged in sample" });
    await userEvent.click(within(sample).getByRole("button", { name: "Night" }));
    expect(pageMode()).toBe("night");
    const mode = screen.getByRole("group", { name: "Mode" });
    expect(within(mode).getByRole("button", { name: "Night" })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows both top bar states, with the logo going home", () => {
    renderAt();
    const brandLinks = screen.getAllByRole("link", { name: "CampBuddy" });
    brandLinks.forEach((a) => expect(a).toHaveAttribute("href", "/"));
    const dashboard = screen.getByRole("link", { name: "Dashboard" });
    expect(dashboard).toHaveClass("rounded-full", "bg-chip");
    expect(dashboard).toHaveAttribute("href", "/dashboard");
    const loggedIn = within(dashboard.parentElement as HTMLElement);
    expect(loggedIn.getByRole("link", { name: "How it works" })).toHaveAttribute("href", "/#how-it-works");
    expect(loggedIn.queryByRole("link", { name: "Log in" })).toBeNull();
  });

  it("states the rules in plain words", () => {
    renderAt();
    const rules = within(screen.getByRole("region", { name: "Rules" }));
    expect(rules.getByText(/one orange button/)).toBeInTheDocument();
    expect(rules.getByText(/rounded at the ends/)).toBeInTheDocument();
    expect(rules.getByText(/use mono only for what CampBuddy is doing/)).toBeInTheDocument();
    expect(rules.getByText(/emoji, exclamation marks, or stats as decoration/)).toBeInTheDocument();
    expect(rules.getByText(/cart or hold states to regular users/)).toBeInTheDocument();
  });

  it("is linked from the footer", () => {
    renderAt();
    expect(within(screen.getByRole("contentinfo")).getByRole("link", { name: "Design" })).toHaveAttribute("href", "/design");
  });

  it("shows every scene and every single illustration, and credits both animal packs", () => {
    renderAt();
    const scenes = within(screen.getByRole("list", { name: "Scenes" }));
    const singles = within(screen.getByRole("list", { name: "Cast and props" }));
    for (const spec of ILLUSTRATIONS) {
      const list = spec.kind === "scene" ? scenes : singles;
      expect(list.getByRole("img", { name: spec.label })).toHaveAttribute("src", `/illustrations/${spec.name}-day.png`);
    }
    expect(screen.getByRole("link", { name: "gobkit.com/freebies" })).toHaveAttribute("href", "https://gobkit.com/freebies");
    expect(screen.getByText(/Gobkit Free Animal Pack Vol\.4 and Free Animal Pack Vol\.3 \(farm\), both CC0/)).toBeInTheDocument();
  });

  it("states the illustration rules", () => {
    renderAt();
    const rules = within(screen.getByRole("region", { name: "Rules" }));
    expect(rules.getByText(/one illustration per screen/)).toBeInTheDocument();
    expect(rules.getByText(/Day and night are separate renders/)).toBeInTheDocument();
  });
});
