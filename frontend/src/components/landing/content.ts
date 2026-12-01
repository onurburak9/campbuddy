// All landing-page copy lives here. Voice and rules: see
// docs/superpowers/specs/2026-12-01-landing-page-redesign-design.md
// ("Design language" → "Voice"). Short, camper to camper, no emoji.

export const COMPANY = {
  name: "Maite",
  email: "campbuddy@maite.dev",
};

export const HERO = {
  eyebrow: "watching recreation.gov · around the clock",
  // Paired by mode: day is about getting out, night is about rest.
  headline: {
    day: ["Less refreshing.", "More campfires."],
    night: ["Close the tab.", "We'll keep watch."],
  },
  sentence:
    "We watch your campground for cancellations and tell you the moment a site opens. You book it yourself, so every camper gets a fair shot.",
  primaryCta: "Start watching, free",
  secondaryCta: "How it works",
  rules: ["You book it yourself", "Easy on the parks"],
  dragHint: "drag to look around",
};

export const HOW_IT_WORKS = {
  title: "How it works",
  steps: [
    "Pick a campground and your dates, or a flexible window like any Fri–Sun in July, and your gear.",
    "We watch it around the clock.",
    "The moment a site opens, you get an email or Telegram message with a link straight to it. You book it yourself.",
  ],
};

// "How we camp" states the product rules. Rule 2 describes how CampBuddy
// works today (owner decision, 2026-12-01); change it if that ever changes.
export const HOW_WE_CAMP = {
  title: "How we camp",
  rules: [
    { title: "Less screen, more trail", body: "We do the refreshing so you don't have to, and we only ping you when it matters." },
    { title: "We find it, you book it", body: "CampBuddy spots the opening and sends you the link. The booking is yours." },
    { title: "Easy on the parks", body: "We check at a polite, steady pace and never hammer Recreation.gov." },
    { title: "Honest", body: "No tricks. If something breaks, like Recreation.gov being down, we say so." },
  ],
};

/** The orange button's label for a visitor who is already signed in. */
export const SIGNED_IN_CTA = "Open your dashboard";

export const CLOSING = {
  line: "Your next trip is someone else's cancellation.",
  cta: "Start watching, free",
};

export const FOOTER = {
  notAffiliated: "Not affiliated with Recreation.gov.",
};
