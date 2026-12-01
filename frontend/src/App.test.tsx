import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HERO, SIGNED_IN_CTA } from "./components/landing/content";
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

  it("signed in, the orange buttons open the dashboard instead of signing up", async () => {
    mockSession(true);
    renderApp("/");
    await mainNav().findByRole("link", { name: "Dashboard" });
    // The orange buttons, in the hero and the closing; the top bar and footer have their own Dashboard links.
    const ctas = Array.from(document.querySelectorAll<HTMLAnchorElement>("a.lp-btn-primary"));
    expect(ctas).toHaveLength(2);
    ctas.forEach((a) => {
      expect(a).toHaveAccessibleName(SIGNED_IN_CTA);
      expect(a).toHaveAttribute("href", "/dashboard");
    });
    expect(screen.queryByRole("link", { name: HERO.primaryCta })).toBeNull();
    expect(document.querySelector('a[href="/register"]')).toBeNull();

    await userEvent.click(ctas[0]);
    expect(await screen.findByText("dashboard")).toBeInTheDocument();
  });

  it("signed out, the orange buttons sign up", async () => {
    mockSession(false);
    renderApp("/");
    await mainNav().findByRole("link", { name: "Log in" });
    const ctas = screen.getAllByRole("link", { name: HERO.primaryCta });
    expect(ctas).toHaveLength(2);
    ctas.forEach((a) => expect(a).toHaveAttribute("href", "/register"));
    expect(screen.queryByRole("link", { name: "Dashboard" })).toBeNull();
  });

  it("while the session check is out, the orange buttons keep their place but stay hidden", () => {
    mockSession(true);
    const { container } = renderApp("/");
    const hidden = container.querySelectorAll(".lp-btn-primary");
    expect(hidden).toHaveLength(2);
    hidden.forEach((a) => expect(a).toHaveClass("invisible"));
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
