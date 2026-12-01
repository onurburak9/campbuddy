import { describe, it, expect } from "vitest";

// Every primitive gets its colors from the design tokens (src/index.css), so
// day and night come for free. A hard-coded hex or a `dark:` override here
// would be a color that ignores the mode.
const sources = import.meta.glob(["./*.tsx", "!./*.test.tsx"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;

// The auth pages (log in, register, forgot and reset password) are on tokens too.
const authSources = import.meta.glob(["../auth/*.tsx", "!../auth/*.test.tsx"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;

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


  it.each(["./Button.tsx", "./Tabs.tsx", "./Toggle.tsx", "./Segmented.tsx"])("%s is pill-shaped", (file) => {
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
