import { describe, it, expect } from "vitest";

// Every primitive gets its colors from the design tokens (src/index.css), so
// day and night come for free. A hard-coded hex or a `dark:` override here
// would be a color that ignores the mode.
const sources = import.meta.glob(["./*.tsx", "!./*.test.tsx"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;

// The auth pages (log in, register, forgot and reset password) are on tokens too.
const authSources = import.meta.glob(["../auth/*.tsx", "!../auth/*.test.tsx"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;

// So is the app shell (#117): the menu bar, the scan list, the phone's top bar and the page frame.
// Other app pages join as they move to tokens (#121).
const shellSources = import.meta.glob(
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

// The first-visit and no-scans states (#121).
const emptyStateSources = import.meta.glob(
  ["../scans/WelcomePanel.tsx", "../scans/FirstScanPrompt.tsx", "../layout/EmptyState.tsx"],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

// The new-scan wizard (#119), with the dates fields the scan's Settings form shares.
const wizardSources = import.meta.glob(
  [
    "../wizard/ScanWizardPanel.tsx",
    "../wizard/VerticalStepIndicator.tsx",
    "../scans/DatesFiltersFields.tsx",
    "../scans/WindowRangePicker.tsx",
  ],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

// And the scan page (#118): header, the four tabs, and the form they share with the wizard.
const scanPageSources = import.meta.glob(
  [
    "../scans/ScanDetailPanel.tsx",
    "../scans/ScanDetailHeader.tsx",
    "../scans/OverviewTab.tsx",
    "../scans/StatsRow.tsx",
    "../scans/RunHealthBar.tsx",
    "../scans/OpenSitePanel.tsx",
    "../scans/DailyTrends.tsx",
    "../scans/ConfigCard.tsx",
    "../scans/ResultsTab.tsx",
    "../scans/ResultCard.tsx",
    "../scans/ResultGroupSection.tsx",
    "../scans/GroupedResultsView.tsx",
    "../scans/RunHistoryTab.tsx",
    "../scans/RunRow.tsx",
    "../scans/SettingsTab.tsx",
    "../scans/ScanForm.tsx",
    "../scans/CoverageSummary.tsx",
    "../scans/ScanNotFound.tsx",
  ],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

// And account settings and admin (#120). ConfigCard, in the admin scan view, is
// covered with the scan page above.
const settingsAdminSources = import.meta.glob(
  [
    "../settings/SettingsPage.tsx",
    "../settings/ProfileForm.tsx",
    "../settings/LookSetting.tsx",
    "../admin/AdminPage.tsx",
    "../admin/AdminScansTab.tsx",
    "../admin/AdminUsersTab.tsx",
    "../admin/AdminScanDetailPanel.tsx",
    "../admin/adminTable.ts",
  ],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

function expectTokensOnly(src: string) {
  expect(src).not.toMatch(/\bdark:/);
  expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
}

describe("ui primitives", () => {
  it("finds the primitives", () => {
    expect(Object.keys(sources)).toEqual(expect.arrayContaining(["./Button.tsx", "./Badge.tsx", "./Segmented.tsx", "./Tabs.tsx"]));
  });

  it.each(Object.entries(sources))("%s has no dark: overrides or hex colors", (_file, src) => {
    expectTokensOnly(src);
  });


  it.each(["./Button.tsx", "./Tabs.tsx", "./Toggle.tsx", "./Segmented.tsx", "./ChoiceChip.tsx"])("%s is pill-shaped", (file) => {
    expect(sources[file]).toContain("rounded-full");
    expect(sources[file]).not.toMatch(/rounded-(md|lg|sm)\b/);
  });
});

describe("auth pages", () => {
  it("finds the layout and the four forms", () => {
    expect(Object.keys(authSources)).toEqual(
      expect.arrayContaining([
        "../auth/AuthLayout.tsx",
        "../auth/LoginForm.tsx",
        "../auth/RegisterForm.tsx",
        "../auth/ForgotPasswordForm.tsx",
        "../auth/ResetPasswordForm.tsx",
      ]),
    );
  });

  it.each(Object.entries(authSources))("%s has no dark: overrides or hex colors", (_file, src) => {
    expectTokensOnly(src);
  });

  it.each(Object.entries(authSources))("%s has no emoji", (_file, src) => {
    expect(src).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe("app shell", () => {
  it("finds every shell file", () => {
    expect(Object.keys(shellSources)).toHaveLength(6);
  });

  it.each(Object.entries(shellSources))("%s has no dark: overrides or hex colors", (_file, src) => {
    expectTokensOnly(src);
  });
});

describe("scan page", () => {
  it("finds every scan page file", () => {
    expect(Object.keys(scanPageSources)).toHaveLength(18);
  });

  it.each(Object.entries(scanPageSources))("%s has no dark: overrides or hex colors", (_file, src) => {
    expectTokensOnly(src);
  });
});

describe("new-scan wizard", () => {
  it("finds every wizard file", () => {
    expect(Object.keys(wizardSources)).toHaveLength(4);
  });

  it.each(Object.entries(wizardSources))("%s has no dark: overrides or hex colors", (_file, src) => {
    expectTokensOnly(src);
  });
});

describe("settings and admin", () => {
  it("finds every settings and admin file", () => {
    expect(Object.keys(settingsAdminSources)).toHaveLength(8);
  });

  it.each(Object.entries(settingsAdminSources))("%s has no dark: overrides or hex colors", (_file, src) => {
    expectTokensOnly(src);
  });

  it.each(Object.entries(settingsAdminSources))("%s has no emoji or symbol marks", (_file, src) => {
    expect(src).not.toMatch(/\p{Extended_Pictographic}|[✓✔✗]/u);
  });
});

describe("first visit and no scans", () => {
  it("finds every empty-state file", () => {
    expect(Object.keys(emptyStateSources)).toHaveLength(3);
  });

  it.each(Object.entries(emptyStateSources))("%s has no dark: overrides, hex colors or emoji", (_file, src) => {
    expectTokensOnly(src);
    expect(src).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
