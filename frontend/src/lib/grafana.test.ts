import { describe, it, expect, vi, afterEach } from "vitest";
import { runLogsUrl, scanLogQuery, scanLogsUrl } from "./grafana";

const CONFIG = {
  grafana_url: "https://example.grafana.net",
  grafana_logs_datasource_uid: "grafanacloud-logs",
  grafana_logs_container: "campbuddy-app-1",
};

function panes(url: string) {
  const u = new URL(url);
  expect(u.origin + u.pathname).toBe("https://example.grafana.net/explore");
  expect(u.searchParams.get("schemaVersion")).toBe("1");
  return JSON.parse(u.searchParams.get("panes")!).a;
}

/** The LogQL line filter's regex, as Loki's RE2 would read it (backtick strings are raw). */
function lineRegex(expr: string): RegExp {
  const pattern = expr.match(/\|~ `(.*)`$/)![1].replace("(?i)", "");
  return new RegExp(pattern, "i");
}

afterEach(() => vi.useRealTimers());

describe("Grafana log links", () => {
  it("are hidden when Grafana isn't set up", () => {
    expect(scanLogsUrl({ ...CONFIG, grafana_url: null }, 12)).toBeNull();
    expect(runLogsUrl({ ...CONFIG, grafana_url: null }, 12, { started_at: "2026-06-01T10:00:00Z", finished_at: null })).toBeNull();
  });

  it("open Explore on the logs datasource, filtered to the scan, for the last day", () => {
    const pane = panes(scanLogsUrl(CONFIG, 12)!);
    expect(pane.datasource).toBe("grafanacloud-logs");
    expect(pane.queries[0]).toEqual({
      refId: "A",
      datasource: { uid: "grafanacloud-logs" },
      expr: '{container="campbuddy-app-1"} |~ `(?i)scan[ _](id=)?12\\b`',
    });
    expect(pane.range).toEqual({ from: "now-24h", to: "now" });
  });

  it("match every way the scheduler names a scan, and no other scan", () => {
    const re = lineRegex(scanLogQuery("c", 12));
    for (const line of ["Scan 12: site 42 on 2026-07-03 is new — notifying", "Available notification failed for scan 12: boom",
      "event=cart_add result=success scan_id=12 campsite_id=1", 'Running job "scan_12 (trigger: interval[0:05:00])"'])
      expect(line).toMatch(re);
    for (const line of ["Scan 120: site 1", "scan_id=121", "scan 1 done"]) expect(line).not.toMatch(re);
  });

  it("narrow a run's link to the run, with a minute either side", () => {
    const pane = panes(runLogsUrl(CONFIG, 12, { started_at: "2026-06-01T10:00:00Z", finished_at: "2026-06-01T10:00:30Z" })!);
    expect(pane.range).toEqual({
      from: String(Date.parse("2026-06-01T09:59:00Z")),
      to: String(Date.parse("2026-06-01T10:01:30Z")),
    });
  });

  it("end a run that's still going at now", () => {
    vi.useFakeTimers({ toFake: ["Date"] }).setSystemTime(new Date("2026-06-01T10:05:00Z"));
    const pane = panes(runLogsUrl(CONFIG, 12, { started_at: "2026-06-01T10:00:00Z", finished_at: null })!);
    expect(pane.range.to).toBe(String(Date.parse("2026-06-01T10:05:00Z")));
  });
});
