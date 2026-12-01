import { driver, type DriveStep, type PopoverDOM } from "driver.js";
import "driver.js/dist/driver.css";
import "../styles/tour.css";

const WELCOME_SEEN_KEY = "campbuddy:tour-seen:welcome";
const WIZARD_SEEN_KEY = "campbuddy:tour-seen:wizard";
const WIZARD_DATES_SEEN_KEY = "campbuddy:tour-seen:wizard-dates";

export function hasSeenWelcomeTour(): boolean {
  return localStorage.getItem(WELCOME_SEEN_KEY) === "1";
}

export function hasSeenWizardTour(): boolean {
  return localStorage.getItem(WIZARD_SEEN_KEY) === "1";
}

export function hasSeenWizardDatesTour(): boolean {
  return localStorage.getItem(WIZARD_DATES_SEEN_KEY) === "1";
}

/**
 * Lays out one tour card as in the mockups: step pips and "2 of 4" across the
 * top, then the title and text, then Skip, Back and Next. driver.js renders
 * the parts; this moves them into place and adds the pips and Skip.
 */
export function decoratePopover(popover: PopoverDOM, current: number, total: number, skip: () => void) {
  const head = document.createElement("div");
  head.className = "cb-tour-head";
  const pips = document.createElement("div");
  pips.className = "cb-tour-pips";
  pips.setAttribute("aria-hidden", "true");
  for (let i = 0; i < total; i++) {
    const pip = document.createElement("i");
    if (i === current) pip.className = "on";
    pips.appendChild(pip);
  }
  head.append(pips, popover.progress);
  popover.wrapper.insertBefore(head, popover.title);

  const skipButton = document.createElement("button");
  skipButton.type = "button";
  skipButton.className = "driver-popover-footer-btn cb-tour-skip";
  skipButton.textContent = "Skip";
  skipButton.addEventListener("click", skip);
  popover.footerButtons.insertBefore(skipButton, popover.footerButtons.firstChild);
  // driver.js focuses the card's first button right after this hook returns,
  // which would be Skip. Open on Next instead, so Enter moves on; Tab order
  // still reads Skip, Back, Next, as the card does.
  queueMicrotask(() => popover.nextButton.focus());
}

function runTour(seenKey: string, steps: DriveStep[]): () => void {
  const instance = driver({
    showProgress: true,
    progressText: "{{current}} of {{total}}",
    nextBtnText: "Next",
    prevBtnText: "Back",
    doneBtnText: "Done",
    // Skip and Esc close it; the corner × would be a second way to say the same thing.
    showButtons: ["next", "previous"],
    stagePadding: 6,
    stageRadius: 16,
    popoverOffset: 14,
    onPopoverRender: (popover, { state }) =>
      decoratePopover(popover, state.activeIndex ?? 0, steps.length, () => instance.destroy()),
    onDestroyed: () => localStorage.setItem(seenKey, "1"),
    steps,
  });
  instance.drive();
  return () => instance.destroy();
}

export function startWelcomeTour(): () => void {
  return runTour(WELCOME_SEEN_KEY, [
    {
      element: '[data-tour="scans-list"]',
      popover: {
        title: "Your scans live here",
        description:
          "Each one is a campground and dates we keep watch over. A green dot means we're checking right now.",
      },
    },
    {
      element: '[data-tour="new-scan-button"]',
      popover: {
        title: "Start a scan",
        description: "Pick a campground and your dates, and we'll start watching. It takes about a minute.",
      },
    },
    {
      element: '[data-tour="settings-link"]',
      popover: {
        title: "Where alerts go",
        description: "Choose email, Telegram or both. We'll tell you the moment a site opens, and you book it yourself.",
      },
    },
  ]);
}

export function startWizardProviderTour(): () => void {
  return runTour(WIZARD_SEEN_KEY, [
    {
      element: '[data-tour="provider-select"]',
      popover: {
        title: "Where we look",
        description: "Recreation.gov for now. More are on the way.",
      },
    },
    {
      element: '[data-tour="search-recreation-areas"]',
      popover: {
        title: "Find a recreation area",
        description:
          "Search by name. If you already have its number from a Recreation.gov link " +
          "(like recreation.gov/camping/campgrounds/2991), paste it into \"Add by ID\".",
      },
    },
    {
      element: '[data-tour="narrow-campground-campsite"]',
      popover: {
        title: "Narrow it down, if you like",
        description:
          "Add a campground or a single site to watch just those. Each one works on its own, " +
          "so you don't need a recreation area first.",
      },
    },
  ]);
}

export function startWizardDatesTour(): () => void {
  return runTour(WIZARD_DATES_SEEN_KEY, [
    {
      element: '[data-tour="quick-picks"]',
      popover: {
        title: "Quick picks",
        description:
          "Shortcuts for the usual trips. Each one replaces everything below it: the dates, the nights, " +
          "the days and the weekends switch. You can change any of it afterwards.",
      },
    },
    {
      element: '[data-tour="search-summary"]',
      popover: {
        title: "What you'll actually be searching",
        description:
          "Your settings in plain words, so you can check they say what you meant. It counts nights, " +
          "so it ends on the last night you'd stay: the day before you'd check out.",
      },
    },
    {
      element: '[data-tour="nights-field"]',
      popover: {
        title: "Nights is an exact length",
        description:
          "We only tell you about stays of exactly this many nights, so 2 will not match a single free night. " +
          "Quick picks reset it: the weekend picks set 2, the single-night and whole-month picks set 1.",
      },
    },
  ]);
}
