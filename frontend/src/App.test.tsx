import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import { LANDING_HEADLINE, mainNav, mockSession, renderApp } from "./test/publicPages";

vi.mock("./components/layout/DashboardLayout", () => ({ DashboardLayout: () => <div>dashboard</div> }));
// jsdom has no WebGL; the real scene is covered by its own tests and by e2e.
vi.mock("./components/landing/scene/CampsiteScene", () => ({ default: () => null }));

describe("/ is the landing page for everyone", () => {
  it("signed out", async () => {
    mockSession(false);
    renderApp("/");
    expect(await screen.findByRole("heading", { level: 1, name: LANDING_HEADLINE })).toBeInTheDocument();
    expect(await mainNav().findByRole("link", { name: "Log in" })).toBeInTheDocument();
    expect(screen.queryByText("dashboard")).toBeNull();
  });

  it("signed in, with a way to the dashboard", async () => {
    mockSession(true);
    renderApp("/");
    expect(await mainNav().findByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/dashboard");
    expect(screen.getByRole("heading", { level: 1, name: LANDING_HEADLINE })).toBeInTheDocument();
    expect(screen.queryByText("dashboard")).toBeNull();
  });
});

describe("the dashboard needs a session", () => {
  it.each(["/dashboard", "/scans/new", "/scans/22", "/scans/22/results"])("signed in, %s shows the dashboard", async (path) => {
    mockSession(true);
    renderApp(path);
    expect(await screen.findByText("dashboard")).toBeInTheDocument();
  });

  it.each(["/dashboard", "/scans/22/results"])("signed out, %s goes to login, remembering it", async (path) => {
    mockSession(false);
    renderApp(path, { probeLogin: true });
    expect(await screen.findByText(`login page from=${path}`)).toBeInTheDocument();
    expect(screen.queryByText("dashboard")).toBeNull();
  });
});
