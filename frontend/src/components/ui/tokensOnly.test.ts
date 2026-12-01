import { describe, it, expect } from "vitest";

// Every primitive gets its colors from the design tokens (src/index.css), so
// day and night come for free. A hard-coded hex or a `dark:` override here
// would be a color that ignores the mode.
const sources = import.meta.glob(["./*.tsx", "!./*.test.tsx"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;

// Pages built from the primitives join this list as they move to tokens
// (#116–#121). The app shell: menu bar, scan list, phone top bar, page frame.
const pages = import.meta.glob(
  [
    "../layout/IconSidebar.tsx",
    "../layout/ScanListPanel.tsx",
    "../layout/ScanListItem.tsx",
    "../layout/MobileTopBar.tsx",
    "../layout/DashboardLayout.tsx",
    "../feedback/FeedbackWidget.tsx",
  ],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

describe("ui primitives", () => {
  it("finds the primitives", () => {
    expect(Object.keys(sources)).toEqual(expect.arrayContaining(["./Button.tsx", "./Badge.tsx", "./Segmented.tsx", "./Tabs.tsx"]));
  });

  it.each(Object.entries(sources))("%s has no dark: overrides or hex colors", (_file, src) => {
    expect(src).not.toMatch(/\bdark:/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });


  it.each(["./Button.tsx", "./Tabs.tsx", "./Toggle.tsx", "./Segmented.tsx"])("%s is pill-shaped", (file) => {
    expect(sources[file]).toContain("rounded-full");
    expect(sources[file]).not.toMatch(/rounded-(md|lg|sm)\b/);
  });
});

describe("pages on tokens", () => {
  it("finds every listed page", () => {
    expect(Object.keys(pages)).toHaveLength(6);
  });

  it.each(Object.entries(pages))("%s has no dark: overrides or hex colors", (_file, src) => {
    expect(src).not.toMatch(/\bdark:/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
