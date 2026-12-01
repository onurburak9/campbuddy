import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// Signed out, so the only Dashboard link is the top bar sample's. Signed-in nav: LandingNav.test.
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ isAuthenticated: false, isLoading: false }) }));

import { DesignPage } from "./DesignPage";
import { TOKEN_GROUPS } from "../../styles/tokens";

function renderAt(path = "/design") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/design" element={<DesignPage />} />
      </Routes>
    </MemoryRouter>
  );
}

function mockDevice(night: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: night && query.includes("dark"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

const page = () => screen.getByRole("main").parentElement as HTMLElement;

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

  it("follows the device until someone picks a mode", async () => {
    mockDevice(true);
    renderAt();
    expect(page()).toHaveAttribute("data-mode", "night");
    const mode = screen.getByRole("group", { name: "Mode" });
    expect(within(mode).getByRole("button", { name: "Match my device" })).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(within(mode).getByRole("button", { name: "Day" }));
    expect(page()).toHaveAttribute("data-mode", "day");
    await userEvent.click(within(mode).getByRole("button", { name: "Match my device" }));
    expect(page()).toHaveAttribute("data-mode", "night");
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
});
