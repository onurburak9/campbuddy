import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { RunHealthBar, failureReason, healthNote } from "./RunHealthBar";
import type { ScanRun } from "../../types";

const NOW = new Date("2026-06-24T12:00:00Z");
const run = (id: number, hoursAgo: number, outcome: ScanRun["outcome"]): ScanRun => {
  const at = new Date(NOW.getTime() - hoursAgo * 3600_000).toISOString();
  return { id, scan_id: 1, started_at: at, finished_at: at, outcome, sites_found: 0, error_message: outcome === "error" ? "boom" : null };
};
const at = (hoursAgo: number) =>
  new Date(NOW.getTime() - hoursAgo * 3600_000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

beforeEach(() => vi.useFakeTimers().setSystemTime(NOW));
afterEach(() => vi.useRealTimers());

describe("RunHealthBar", () => {
  it("shows one cell per check, at most 30, with a tooltip", () => {
    const runs = Array.from({ length: 35 }, (_, i) => run(i + 1, i * 0.1, "success"));
    render(<RunHealthBar runs={runs} />);
    expect(screen.getAllByTitle(/ago|now/)).toHaveLength(30);
    expect(screen.getByRole("heading", { name: "Last 30 checks" })).toBeInTheDocument();
  });

  it("counts a check that found nothing as one that went through", () => {
    render(<RunHealthBar runs={[run(2, 1, "no_results"), run(1, 2, "success")]} lastRunSeconds={4.1} />);
    expect(screen.getByText("All 2 checks went through.")).toBeInTheDocument();
    expect(screen.getByText(/took 4s/)).toBeInTheDocument();
  });

  it("says when there are no checks yet", () => {
    render(<RunHealthBar runs={[]} />);
    expect(screen.getByText(/No checks yet/)).toBeInTheDocument();
  });
});

describe("healthNote", () => {
  it("names one failed check that was retried", () => {
    expect(healthNote([run(3, 1, "success"), run(2, 2, "error"), run(1, 3, "success")], NOW)).toBe(
      `One failed check at ${at(2)}. We retried on the next run.`,
    );
  });

  it("says the latest check failed and will be retried", () => {
    expect(healthNote([run(2, 1, "error"), run(1, 2, "success")], NOW)).toBe(
      `The last check failed at ${at(1)}. We'll try again on the next run.`,
    );
  });

  it("counts several failures and gives the latest", () => {
    expect(healthNote([run(3, 1, "success"), run(2, 2, "error"), run(1, 3, "error")], NOW)).toBe(
      `2 failed checks, the last at ${at(2)}. We retried on the next run.`,
    );
  });
});

describe("failure reasons", () => {
  it("names the cause when the error says it clearly", () => {
    const timedOut = { ...run(2, 2, "error"), error_message: "httpx.ReadTimeout: timed out" };
    expect(healthNote([run(3, 1, "success"), timedOut], NOW)).toBe(
      `One failed check at ${at(2)} (Recreation.gov timed out). We retried on the next run.`,
    );
  });

  it.each([
    ["httpx.ReadTimeout: timed out", "Recreation.gov timed out"],
    ["HTTP 429 Too Many Requests", "Recreation.gov asked us to slow down"],
    ["503 Service Unavailable", "Recreation.gov was down"],
  ])("explains %s", (message, reason) => {
    expect(failureReason(message)).toBe(reason);
  });

  it("doesn't guess when the error isn't clear", () => {
    expect(failureReason("KeyError: 'campsites'")).toBeNull();
    expect(failureReason(null)).toBeNull();
  });
});
