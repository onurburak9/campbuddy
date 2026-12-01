import type { AdminConfig, ScanRun } from "../types";

/**
 * The scheduler names a scan as "Scan 12:", "scan 12" or "scan_id=12" (and its
 * job as "scan_12"). The word boundary keeps scan 12 from matching scan 120.
 * Backticks make it a raw LogQL string, so \b needs no escaping.
 */
export function scanLogQuery(container: string, scanId: number): string {
  return `{container="${container}"} |~ \`(?i)scan[ _](id=)?${scanId}\\b\``;
}

/** A Grafana Explore link to these logs, in the shape Grafana's own deeplinks use. */
function exploreUrl(config: AdminConfig, expr: string, from: string, to: string): string | null {
  if (!config.grafana_url) return null;
  const uid = config.grafana_logs_datasource_uid;
  const panes = { a: { datasource: uid, queries: [{ refId: "A", datasource: { uid }, expr }], range: { from, to } } };
  return `${config.grafana_url}/explore?schemaVersion=1&panes=${encodeURIComponent(JSON.stringify(panes))}`;
}

/** A scan's logs over the last day. */
export function scanLogsUrl(config: AdminConfig, scanId: number): string | null {
  return exploreUrl(config, scanLogQuery(config.grafana_logs_container, scanId), "now-24h", "now");
}

const MARGIN_MS = 60_000;

/** One run's logs, from a minute before it started to a minute after it ended (or now, if it's still going). */
export function runLogsUrl(config: AdminConfig, scanId: number, run: Pick<ScanRun, "started_at" | "finished_at">): string | null {
  const from = new Date(run.started_at).getTime() - MARGIN_MS;
  const to = run.finished_at ? new Date(run.finished_at).getTime() + MARGIN_MS : Date.now();
  return exploreUrl(config, scanLogQuery(config.grafana_logs_container, scanId), String(from), String(to));
}
