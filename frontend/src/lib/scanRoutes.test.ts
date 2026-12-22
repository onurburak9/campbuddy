import { describe, it, expect } from "vitest";
import { campgroundResultsPath, parseScanId, parseScanTab, scanPath } from "./scanRoutes";

describe("scanPath", () => {
  it("leaves the tab off for Overview", () => {
    expect(scanPath(7)).toBe("/scans/7");
    expect(scanPath(7, "overview")).toBe("/scans/7");
  });

  it("appends the other tabs", () => {
    expect(scanPath(7, "results")).toBe("/scans/7/results");
    expect(scanPath(7, "runs")).toBe("/scans/7/runs");
    expect(scanPath(7, "settings")).toBe("/scans/7/settings");
  });
});

describe("campgroundResultsPath", () => {
  it("opens Results on one campground", () => expect(campgroundResultsPath(7, 232447)).toBe("/scans/7/results?campground=232447"));
});

describe("parseScanId", () => {
  it("accepts positive integers", () => {
    expect(parseScanId("22")).toBe(22);
  });

  it.each([undefined, "", "abc", "new", "0", "-1", "1.5", "1e3", " 2", "99999999999999999999"])(
    "rejects %j",
    (segment) => {
      expect(parseScanId(segment)).toBeNull();
    },
  );
});

describe("parseScanTab", () => {
  it("returns known tabs", () => {
    expect(parseScanTab("results")).toBe("results");
    expect(parseScanTab("runs")).toBe("runs");
    expect(parseScanTab("settings")).toBe("settings");
  });

  it("falls back to overview for missing or unknown segments", () => {
    expect(parseScanTab(undefined)).toBe("overview");
    expect(parseScanTab("bogus")).toBe("overview");
    expect(parseScanTab("Results")).toBe("overview");
  });
});
