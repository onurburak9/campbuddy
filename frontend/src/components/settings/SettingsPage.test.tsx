import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { MODE_KEY, ModeProvider } from "../../contexts/ModeContext";

vi.mock("../layout/IconSidebar", () => ({ IconSidebar: () => <div data-testid="sidebar" /> }));
vi.mock("./ProfileForm", () => ({
  // Look goes in the middle of the form, as `between`.
  ProfileForm: ({ between }: { between?: React.ReactNode }) => <div>profile-form{between}</div>,
}));
vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: 1, email: "a@b.c", scan_limit: 5, scans_used: 0, has_telegram: true } }),
}));

import { SettingsPage } from "./SettingsPage";

const renderPage = () => render(<ModeProvider><MemoryRouter><SettingsPage /></MemoryRouter></ModeProvider>);

beforeEach(() => localStorage.clear());

describe("SettingsPage", () => {
  it("renders a mobile header with a hamburger and the Settings title", () => {
    renderPage();
    expect(screen.getByRole("button", { name: /open menu/i })).toBeInTheDocument();
    expect(within(screen.getByRole("main")).getByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
    expect(screen.getByText("your account")).toBeInTheDocument();
    expect(screen.getByText("profile-form")).toBeInTheDocument();
  });

  it("sets the site-wide mode from Look, starting on Match my device", async () => {
    renderPage();
    const look = screen.getByRole("group", { name: "Look" });
    expect(within(look).getByRole("button", { name: "Match my device" })).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(within(look).getByRole("button", { name: "Night" }));
    expect(document.documentElement.dataset.mode).toBe("night");
    expect(localStorage.getItem(MODE_KEY)).toBe("night");

    await userEvent.click(within(look).getByRole("button", { name: "Match my device" }));
    expect(localStorage.getItem(MODE_KEY)).toBeNull();
  });
});
