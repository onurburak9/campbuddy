import { describe, it, expect } from "vitest";
import { loginRedirectTarget, locationPath, safeRedirectPath } from "./loginRedirect";

describe("safeRedirectPath", () => {
  it.each([
    ["/scans/22/results", "/scans/22/results"],
    ["/settings", "/settings"],
    ["/admin?tab=users#top", "/admin?tab=users#top"],
    ["/", "/"],
  ])("keeps the in-app path %s", (from, expected) => {
    expect(safeRedirectPath(from)).toBe(expected);
  });

  it.each([
    ["protocol-relative", "//evil.com"],
    ["protocol-relative with path", "//evil.com/scans/1"],
    ["backslash", "/\\evil.com"],
    ["tab trick", "/\t/evil.com"],
    ["newline trick", "/\n/evil.com"],
    ["absolute https", "https://evil.com"],
    ["absolute same-looking", "https://localhost/scans/1"],
    ["javascript:", "javascript:alert(1)"],
    ["relative without slash", "scans/1"],
    ["empty", ""],
    ["login itself", "/login"],
  ])("falls back to / for %s", (_label, from) => {
    expect(safeRedirectPath(from)).toBe("/");
  });

  it.each([undefined, null, 42, { pathname: "/scans/1" }])("falls back to / for non-string %j", (from) => {
    expect(safeRedirectPath(from)).toBe("/");
  });
});

describe("loginRedirectTarget", () => {
  it("reads from router state", () => {
    expect(loginRedirectTarget({ from: "/scans/22/results" })).toBe("/scans/22/results");
  });

  it("falls back to / with no state", () => {
    expect(loginRedirectTarget(null)).toBe("/");
    expect(loginRedirectTarget(undefined)).toBe("/");
  });
});

describe("locationPath", () => {
  it("joins pathname, search and hash", () => {
    expect(locationPath({ pathname: "/scans/1/runs", search: "?a=1", hash: "#x" })).toBe("/scans/1/runs?a=1#x");
  });
});
