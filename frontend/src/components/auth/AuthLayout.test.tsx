import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LANDING_HEADLINE, mainNav, mockSession, renderApp } from "../../test/publicPages";

vi.mock("../layout/DashboardLayout", () => ({ DashboardLayout: () => <div>dashboard</div> }));
// jsdom has no WebGL; the real scene is covered by its own tests and by e2e.
vi.mock("../landing/scene/CampsiteScene", () => ({ default: () => <div data-testid="campsite-scene" /> }));

const AUTH_PAGES: [string, RegExp][] = [
  ["/login", /Welcome back/],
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
