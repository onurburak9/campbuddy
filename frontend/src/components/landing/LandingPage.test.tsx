import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

// jsdom has no WebGL; the real scene is covered by its own tests and by e2e.
vi.mock("./scene/CampsiteScene", () => ({ default: () => <div data-testid="campsite-scene" /> }));
// HomeRoute shows the landing page only to signed-out visitors. Signed-in nav: LandingNav.test.
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ isAuthenticated: false, isLoading: false }) }));

import { LandingPage } from "./LandingPage";
import { PrivacyPage } from "./PrivacyPage";
import { COMPANY, HERO, HOW_IT_WORKS, HOW_WE_CAMP } from "./content";
import { MODE_KEY, ModeProvider } from "../../contexts/ModeContext";
import { mockDevice } from "../../test/device";
import { blockStorage } from "../../test/storage";

function renderIn(ui: React.ReactElement) {
  return render(<ModeProvider><MemoryRouter>{ui}</MemoryRouter></ModeProvider>);
}
const pageMode = () => document.documentElement.dataset.mode;
const headline = () => screen.getByRole("heading", { level: 1 });

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("LandingPage", () => {
  it("renders the hero, how it works, how we camp, the closing and the footer", () => {
    renderIn(<LandingPage />);
    expect(headline()).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: HOW_IT_WORKS.title })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: HOW_WE_CAMP.title })).toBeInTheDocument();
    HOW_IT_WORKS.steps.forEach((s) => expect(screen.getByText(s)).toBeInTheDocument());
    HOW_WE_CAMP.rules.forEach((r) => expect(screen.getByRole("heading", { name: r.title })).toBeInTheDocument());
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
  });

  it("points every signup button at /register and the nav at /login", () => {
    renderIn(<LandingPage />);
    const signups = screen.getAllByRole("link", { name: HERO.primaryCta });
    expect(signups.length).toBe(2);
    signups.forEach((a) => expect(a).toHaveAttribute("href", "/register"));
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
  });

  it("links How it works to its section", () => {
    const { container } = renderIn(<LandingPage />);
    expect(container.querySelector("#how-it-works")).not.toBeNull();
    screen.getAllByRole("link", { name: "How it works" }).forEach((a) =>
      expect(a.getAttribute("href")).toMatch(/#how-it-works$/),
    );
  });

  it("puts a hidden contour divider between each pair of sections", () => {
    const { container } = renderIn(<LandingPage />);
    const main = container.querySelector("main")!;
    const sequence = Array.from(main.children).map((el) =>
      el.getAttribute("data-testid") === "contour-divider" ? "divider" : el.id || el.getAttribute("aria-label"),
    );
    expect(sequence).toEqual(["top", "divider", "how-it-works", "divider", "how-we-camp", "divider", "Get started"]);
    screen.getAllByTestId("contour-divider").forEach((d) => {
      expect(d).toHaveAttribute("aria-hidden", "true");
      // Colored by the token, so the lines follow day and night.
      expect(d).toHaveAttribute("stroke", "var(--ink)");
      expect(d.querySelectorAll("path")).toHaveLength(2);
    });
  });

  it("loads the campsite scene in the hero", async () => {
    renderIn(<LandingPage />);
    expect(await screen.findByTestId("campsite-scene")).toBeInTheDocument();
  });

  it("credits the company, the contact address and privacy, and disclaims Recreation.gov", () => {
    renderIn(<LandingPage />);
    const footer = screen.getByRole("contentinfo");
    expect(within(footer).getByRole("link", { name: COMPANY.email })).toHaveAttribute("href", `mailto:${COMPANY.email}`);
    expect(within(footer).getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
    expect(footer).toHaveTextContent(/not affiliated with recreation\.gov/i);
  });

  it("never promises holds, carts or a speed advantage", () => {
    const { container } = renderIn(<LandingPage />);
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/\bcart\b|\bhold(s|ing)?\b|auto-hold|move first|guarantee/i);
    expect(text).not.toMatch(/free for campers/i);
  });

  it("keeps the body copy within 250 words", () => {
    const { container } = renderIn(<LandingPage />);
    const main = container.querySelector("main")!;
    const words = (main.textContent ?? "").split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
    expect(words.length).toBeLessThanOrEqual(250);
  });

  it("uses no emoji", () => {
    const { container } = renderIn(<LandingPage />);
    // © and ® are "pictographic" in Unicode but aren't emoji.
    expect(container.textContent).not.toMatch(/(?![©®™])\p{Extended_Pictographic}/u);
  });
});

describe("day / night", () => {
  it("follows the device by default", () => {
    mockDevice(true);
    renderIn(<LandingPage />);
    expect(pageMode()).toBe("night");
    expect(headline()).toHaveAccessibleName(HERO.headline.night.join(" "));
    expect(screen.getByRole("button", { name: "Night" })).toHaveAttribute("aria-pressed", "true");
  });

  it("is day on a day device", () => {
    mockDevice(false);
    renderIn(<LandingPage />);
    expect(pageMode()).toBe("day");
    expect(headline()).toHaveAccessibleName(HERO.headline.day.join(" "));
  });

  it("switches when the device does, until the visitor picks", () => {
    const device = mockDevice(false);
    renderIn(<LandingPage />);
    device.switchTo("night");
    expect(pageMode()).toBe("night");
    expect(headline()).toHaveAccessibleName(HERO.headline.night.join(" "));
  });

  it("the toggle switches the whole page, the headline and the pressed state", async () => {
    localStorage.setItem(MODE_KEY, "day");
    const user = userEvent.setup();
    renderIn(<LandingPage />);
    const night = screen.getByRole("button", { name: "Night" });
    const day = screen.getByRole("button", { name: "Day" });
    expect(day).toHaveAttribute("aria-pressed", "true");
    await user.click(night);
    expect(pageMode()).toBe("night");
    expect(night).toHaveAttribute("aria-pressed", "true");
    expect(day).toHaveAttribute("aria-pressed", "false");
    expect(headline()).toHaveAccessibleName(HERO.headline.night.join(" "));
  });

  it("remembers the visitor's choice over the device", async () => {
    mockDevice(false);
    const user = userEvent.setup();
    const first = renderIn(<LandingPage />);
    await user.click(screen.getByRole("button", { name: "Night" }));
    expect(localStorage.getItem(MODE_KEY)).toBe("night");
    first.unmount();
    renderIn(<LandingPage />);
    expect(pageMode()).toBe("night");
  });

  it("still works when storage is blocked", async () => {
    blockStorage();
    const user = userEvent.setup();
    renderIn(<LandingPage />);
    await user.click(screen.getByRole("button", { name: "Night" }));
    expect(pageMode()).toBe("night");
  });
});

describe("PrivacyPage", () => {
  it("renders the policy with a contact address and no day/night toggle", () => {
    renderIn(<PrivacyPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "What we collect" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: COMPANY.email }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("group", { name: "Day or night" })).toBeNull();
  });

  it("says auto-hold is limited, not something every user turns on", () => {
    const { container } = renderIn(<PrivacyPage />);
    expect(container.textContent).toMatch(/admins only|limited to admins/i);
    expect(container.textContent).not.toMatch(/only if you turn on auto-hold/i);
  });
});

describe("act warnings", () => {
  it("rendering settles without pending updates", async () => {
    renderIn(<LandingPage />);
    await act(async () => {});
  });
});
