import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LANDING_HEADLINE, mainNav, mockSession, renderApp } from "../../test/publicPages";
import { MODE_KEY } from "../../contexts/ModeContext";
import { mockDevice } from "../../test/device";

vi.mock("../layout/DashboardLayout", () => ({ DashboardLayout: () => <div>dashboard</div> }));
// jsdom has no WebGL; the real scene is covered by its own tests and by e2e.
vi.mock("../landing/scene/CampsiteScene", () => ({ default: () => <div data-testid="campsite-scene" /> }));

const AUTH_PAGES: [string, RegExp][] = [
  ["/login", /Log in/],
  ["/register", /Create an account/],
  ["/forgot-password", /Forgot password/],
  ["/reset-password?token=abc", /Set a new password/],
];

describe("auth pages, signed out", () => {
  it.each(AUTH_PAGES)("%s has the public top bar, and its logo goes to the landing page", async (path, title) => {
    mockSession(false);
    renderApp(path);
    expect(await screen.findByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(mainNav().getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    expect(mainNav().queryByRole("link", { name: "Dashboard" })).toBeNull();

    await userEvent.click(mainNav().getByRole("link", { name: "CampBuddy" }));
    expect(await screen.findByRole("heading", { level: 1, name: LANDING_HEADLINE })).toBeInTheDocument();
  });
});

describe("auth pages, signed in", () => {
  it.each(AUTH_PAGES)("%s sends the visitor to the dashboard, never showing Log in", async (path) => {
    mockSession(true);
    renderApp(path);
    expect(await screen.findByText("dashboard")).toBeInTheDocument();
    expect(screen.queryByText("Log in")).toBeNull();
  });
});

describe("auth pages, day and night", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it.each(AUTH_PAGES)("%s follows the device, and its top bar switches the site-wide mode", async (path, title) => {
    mockDevice(true);
    mockSession(false);
    renderApp(path);
    expect(await screen.findByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(document.documentElement.dataset.mode).toBe("night");

    const toggle = within(mainNav().getByRole("group", { name: "Day or night" }));
    await userEvent.click(toggle.getByRole("button", { name: "Day" }));
    expect(document.documentElement.dataset.mode).toBe("day");
    expect(localStorage.getItem(MODE_KEY)).toBe("day");
  });
});

describe("auth pages, buttons", () => {
  it.each(AUTH_PAGES)("%s has one orange button", async (path, title) => {
    mockSession(false);
    const { container } = renderApp(path);
    await screen.findByRole("heading", { level: 1, name: title });
    expect(container.querySelectorAll(".bg-accent")).toHaveLength(1);
  });
});
