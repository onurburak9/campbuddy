import { describe, it, expect } from "vitest";
import { loginRedirectTarget, loginUrlFor, locationPath, safeRedirectPath } from "./loginRedirect";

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
  const at = (state: unknown, search = "") => loginRedirectTarget({ state, search });

  it("reads from router state", () => {
    expect(at({ from: "/scans/22/results" })).toBe("/scans/22/results");
  });

  it("reads the ?from query when there's no router state", () => {
    expect(at(null, "?from=%2Fscans%2F22%2Fresults%3Fx%3D1")).toBe("/scans/22/results?x=1");
  });

  it("prefers router state over the query", () => {
    expect(at({ from: "/settings" }, "?from=%2Fadmin")).toBe("/settings");
  });

  it.each(["?from=%2F%2Fevil.com", "?from=https%3A%2F%2Fevil.com", "?from=%2F%5Cevil.com", "?from="])(
    "ignores an off-site query %s",
    (search) => {
      expect(at(null, search)).toBe("/");
    },
  );

  it("falls back to / with no state or query", () => {
    expect(at(null)).toBe("/");
    expect(at(undefined)).toBe("/");
  });
});

describe("loginUrlFor", () => {
  it("carries the path, query and hash as ?from", () => {
    const url = loginUrlFor("/scans/22/results?x=1#top");
    expect(url).toBe("/login?from=%2Fscans%2F22%2Fresults%3Fx%3D1%23top");
    expect(loginRedirectTarget({ state: null, search: url.slice("/login".length) })).toBe("/scans/22/results?x=1#top");
  });

  it.each(["/", "/login", "//evil.com"])("omits ?from for %s", (path) => {
    expect(loginUrlFor(path)).toBe("/login");
  });
});

describe("locationPath", () => {
  it("joins pathname, search and hash", () => {
    expect(locationPath({ pathname: "/scans/1/runs", search: "?a=1", hash: "#x" })).toBe("/scans/1/runs?a=1#x");
  });
});
