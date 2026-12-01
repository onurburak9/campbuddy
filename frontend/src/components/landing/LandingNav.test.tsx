import { describe, it, expect, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LANDING_HEADLINE, mainNav, mockSession, renderPublicPage } from "../../test/publicPages";

// jsdom has no WebGL; the real scene is covered by its own tests and by e2e.
vi.mock("./scene/CampsiteScene", () => ({ default: () => <div data-testid="campsite-scene" /> }));

const footer = () => within(screen.getByRole("contentinfo"));

describe("public top bar and footer, signed out", () => {
  it("offers How it works and Log in, and no Dashboard", async () => {
    mockSession(false);
    renderPublicPage("/privacy");
    expect(await mainNav().findByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    expect(mainNav().getByRole("link", { name: "How it works" })).toHaveAttribute("href", "/#how-it-works");
    expect(mainNav().getByRole("link", { name: "CampBuddy" })).toHaveAttribute("href", "/");
    expect(footer().getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    expect(screen.queryByRole("link", { name: "Dashboard" })).toBeNull();
  });

  it.each(["/privacy", "/design"])("the logo on %s goes to the landing page", async (path) => {
    mockSession(false);
    renderPublicPage(path);
    await userEvent.click(mainNav().getByRole("link", { name: "CampBuddy" }));
    expect(await screen.findByRole("heading", { level: 1, name: LANDING_HEADLINE })).toBeInTheDocument();
  });
});

describe("public top bar and footer, signed in", () => {
  it("offers a Dashboard chip instead of Log in and How it works", async () => {
    mockSession(true);
    renderPublicPage("/privacy");
    const dashboard = await mainNav().findByRole("link", { name: "Dashboard" });
    expect(dashboard).toHaveAttribute("href", "/");
    expect(dashboard).toHaveClass("rounded-full", "bg-chip");
    expect(mainNav().getByRole("link", { name: "CampBuddy" })).toHaveAttribute("href", "/");
    expect(mainNav().queryByRole("link", { name: "How it works" })).toBeNull();
    expect(footer().getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/");
    expect(screen.queryByText("Log in")).toBeNull();
  });

  it.each(["/privacy", "/design"])("the logo and Dashboard on %s go to the dashboard", async (path) => {
    mockSession(true);
    const first = renderPublicPage(path);
    await userEvent.click(await mainNav().findByRole("link", { name: "Dashboard" }));
    expect(await screen.findByText("dashboard")).toBeInTheDocument();
    first.unmount();

    renderPublicPage(path);
    await mainNav().findByRole("link", { name: "Dashboard" });
    await userEvent.click(mainNav().getByRole("link", { name: "CampBuddy" }));
    expect(await screen.findByText("dashboard")).toBeInTheDocument();
  });

  it("on /design, keeps Log in out of the top bar and footer (the samples still show it)", async () => {
    mockSession(true);
    renderPublicPage("/design");
    await mainNav().findByRole("link", { name: "Dashboard" });
    expect(mainNav().queryByText("Log in")).toBeNull();
    expect(footer().queryByText("Log in")).toBeNull();
  });
});

describe("public top bar and footer, while the session check is out", () => {
  it("offers neither Log in nor Dashboard", async () => {
    mockSession(true);
    renderPublicPage("/privacy");
    // The first render is before /auth/me answers.
    expect(screen.queryByRole("link", { name: "Log in" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Dashboard" })).toBeNull();
    expect(mainNav().getByRole("link", { name: "CampBuddy" })).toHaveAttribute("href", "/");
    await mainNav().findByRole("link", { name: "Dashboard" });
  });
});
