import { describe, it, expect, vi, beforeEach } from "vitest";

const { driveMock, destroyMock, driverMock } = vi.hoisted(() => {
  const driveMock = vi.fn();
  const destroyMock = vi.fn();
  const driverMock = vi.fn((_config: any) => ({ drive: driveMock, destroy: destroyMock }));
  return { driveMock, destroyMock, driverMock };
});

vi.mock("driver.js", () => ({ driver: driverMock }));

import {
  startWelcomeTour,
  hasSeenWelcomeTour,
  startWizardProviderTour,
  hasSeenWizardTour,
  startWizardDatesTour,
  hasSeenWizardDatesTour,
  decoratePopover,
} from "./tour";
import type { PopoverDOM } from "driver.js";

describe("tour", () => {
  beforeEach(() => {
    localStorage.clear();
    driverMock.mockClear();
    driveMock.mockClear();
    destroyMock.mockClear();
  });

  it("returns a stop function that destroys the driver instance", () => {
    const stop = startWelcomeTour();
    expect(destroyMock).not.toHaveBeenCalled();
    stop();
    expect(destroyMock).toHaveBeenCalledTimes(1);
  });

  describe("welcome tour", () => {
    it("opens on a welcome card, then targets the 3 welcome-screen data-tour selectors in order", () => {
      startWelcomeTour();
      const config = driverMock.mock.calls[0][0];
      expect(config.steps.map((s: any) => s.element)).toEqual([
        undefined,
        '[data-tour="scans-list"]',
        '[data-tour="new-scan-button"]',
        '[data-tour="settings-link"]',
      ]);
      expect(driveMock).toHaveBeenCalledTimes(1);
    });

    it("counts the stops after the welcome card in its line", () => {
      startWelcomeTour();
      const [welcome, ...stops] = driverMock.mock.calls[0][0].steps;
      expect(welcome.popover.title).toBe("Welcome to camp.");
      expect(stops).toHaveLength(3);
      expect(welcome.popover.description).toBe("Three quick stops and you'll know your way around.");
    });

    it("puts the fox and lamb picture across the top of the welcome card only", () => {
      startWelcomeTour();
      const config = driverMock.mock.calls[0][0];
      const card = (index: number) => {
        const wrapper = document.createElement("div");
        const title = document.createElement("header");
        const footerButtons = document.createElement("span");
        const nextButton = document.createElement("button");
        footerButtons.appendChild(nextButton);
        wrapper.append(title, footerButtons);
        config.onPopoverRender({ wrapper, title, footerButtons, progress: document.createElement("span"), nextButton }, { state: { activeIndex: index } });
        return wrapper;
      };
      const first = card(0);
      const hero = first.firstElementChild!;
      expect(hero).toHaveClass("cb-tour-hero");
      expect(hero).toHaveAttribute("aria-hidden", "true");
      expect([...hero.querySelectorAll("img")].map((i) => i.getAttribute("src"))).toEqual([
        "/illustrations/tour-day.png",
        "/illustrations/tour-night.png",
      ]);
      expect(hero.querySelector("source")).toHaveAttribute("srcset", "/illustrations/tour-day.webp 1x, /illustrations/tour-day@2x.webp 2x");
      expect(card(1).querySelector(".cb-tour-hero")).toBeNull();
    });

    it("has not been seen until the tour is destroyed", () => {
      expect(hasSeenWelcomeTour()).toBe(false);
      startWelcomeTour();
      expect(hasSeenWelcomeTour()).toBe(false);
      const config = driverMock.mock.calls[0][0];
      config.onDestroyed();
      expect(hasSeenWelcomeTour()).toBe(true);
    });
  });

  describe("wizard provider tour", () => {
    it("targets the 3 wizard data-tour selectors in order", () => {
      startWizardProviderTour();
      const config = driverMock.mock.calls[0][0];
      expect(config.steps.map((s: any) => s.element)).toEqual([
        '[data-tour="provider-select"]',
        '[data-tour="search-recreation-areas"]',
        '[data-tour="narrow-campground-campsite"]',
      ]);
      expect(driveMock).toHaveBeenCalledTimes(1);
    });

    it("has not been seen until the tour is destroyed", () => {
      expect(hasSeenWizardTour()).toBe(false);
      startWizardProviderTour();
      expect(hasSeenWizardTour()).toBe(false);
      const config = driverMock.mock.calls[0][0];
      config.onDestroyed();
      expect(hasSeenWizardTour()).toBe(true);
    });
  });

  describe("wizard dates tour", () => {
    it("targets the quick picks, the summary and the nights field in order", () => {
      startWizardDatesTour();
      const config = driverMock.mock.calls[0][0];
      expect(config.steps.map((s: any) => s.element)).toEqual([
        '[data-tour="quick-picks"]',
        '[data-tour="search-summary"]',
        '[data-tour="nights-field"]',
      ]);
      expect(driveMock).toHaveBeenCalledTimes(1);
    });

    it("warns that a quick pick overwrites the nights preference", () => {
      startWizardDatesTour();
      const config = driverMock.mock.calls[0][0];
      const text = config.steps.map((s: any) => s.popover.description).join(" ");
      expect(text).toMatch(/replace|reset|overwrit/i);
      expect(text).toMatch(/nights/i);
    });

    it("avoids angle-bracket placeholders, which driver.js strips as HTML tags", () => {
      startWizardDatesTour();
      for (const step of driverMock.mock.calls[0][0].steps) {
        expect(step.popover.description).not.toMatch(/<[a-z]/i);
      }
    });

    it("is tracked separately from the provider tour", () => {
      startWizardProviderTour();
      driverMock.mock.calls[0][0].onDestroyed();
      expect(hasSeenWizardTour()).toBe(true);
      expect(hasSeenWizardDatesTour()).toBe(false);
    });

    it("has not been seen until the tour is destroyed", () => {
      expect(hasSeenWizardDatesTour()).toBe(false);
      startWizardDatesTour();
      driverMock.mock.calls[0][0].onDestroyed();
      expect(hasSeenWizardDatesTour()).toBe(true);
    });
  });
});

describe("tour card", () => {
  function fakePopover(): PopoverDOM {
    const wrapper = document.createElement("div");
    const title = document.createElement("header");
    const footerButtons = document.createElement("span");
    const progress = document.createElement("span");
    progress.textContent = "2 of 4";
    const nextButton = document.createElement("button");
    nextButton.textContent = "Next";
    footerButtons.appendChild(nextButton);
    wrapper.append(title, footerButtons);
    document.body.appendChild(wrapper);
    return { wrapper, title, footerButtons, progress, nextButton } as unknown as PopoverDOM;
  }

  it("shows a pip per step with the current one lit, and the count beside them", () => {
    const popover = fakePopover();
    decoratePopover(popover, 1, 4, vi.fn());
    const head = popover.wrapper.firstElementChild!;
    expect(head.nextElementSibling).toBe(popover.title);
    const pips = head.querySelectorAll(".cb-tour-pips i");
    expect(pips).toHaveLength(4);
    expect([...pips].map((p) => p.className)).toEqual(["", "on", "", ""]);
    expect(head).toHaveTextContent("2 of 4");
  });

  it("adds a Skip button first in the footer that ends the tour", () => {
    const popover = fakePopover();
    const skip = vi.fn();
    decoratePopover(popover, 0, 3, skip);
    const first = popover.footerButtons.firstElementChild as HTMLButtonElement;
    expect(first).toHaveTextContent("Skip");
    first.click();
    expect(skip).toHaveBeenCalledOnce();
  });

  it("opens on Next, after driver.js focuses the first button", async () => {
    const popover = fakePopover();
    decoratePopover(popover, 0, 3, vi.fn());
    // What driver.js does right after the hook returns.
    (popover.footerButtons.firstElementChild as HTMLButtonElement).focus();
    await Promise.resolve();
    expect(document.activeElement).toBe(popover.nextButton);
  });

  it("uses the house wording: Back, Next, '2 of 4', and no corner ×", () => {
    startWelcomeTour();
    const config = driverMock.mock.calls[0][0];
    expect(config).toMatchObject({ prevBtnText: "Back", nextBtnText: "Next", progressText: "{{current}} of {{total}}" });
    expect(config.showButtons).not.toContain("close");
  });

  it("uses no emoji or exclamation marks in any tour", () => {
    startWelcomeTour();
    startWizardProviderTour();
    startWizardDatesTour();
    for (const [config] of driverMock.mock.calls) {
      for (const step of config.steps) {
        const text = `${step.popover.title} ${step.popover.description}`;
        expect(text).not.toMatch(/\p{Extended_Pictographic}|!/u);
      }
    }
  });
});
