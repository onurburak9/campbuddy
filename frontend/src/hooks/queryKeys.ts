export const queryKeys = {
  me: ["me"] as const,
  profile: ["profile"] as const,
  scans: ["scans"] as const,
  adminUsers: ["admin", "users"] as const,
  adminScans: ["admin", "scans"] as const,
  adminScan: (id: number) => ["admin", "scans", id] as const,
  adminScanResults: (id: number) => ["admin", "scans", id, "results"] as const,
  adminScanAlerts: (id: number) => ["admin", "scans", id, "alerts"] as const,
  adminScanCartSummary: (id: number, days: number) => ["admin", "scans", id, "cart-summary", days] as const,
  adminCartSummary: (days: number) => ["admin", "cart-summary", days] as const,
  adminConfig: ["admin", "config"] as const,
  adminScanRuns: (id: number, page: number, pageSize: number, outcome?: string, startedAfter?: string) =>
    ["admin", "scans", id, "runs", { page, pageSize, outcome: outcome ?? null, startedAfter: startedAfter ?? null }] as const,
  scan: (id: number) => ["scans", id] as const,
  stats: (id: number) => ["scans", id, "stats"] as const,
  dailyStats: (id: number, days: number) => ["scans", id, "stats", "daily", { days }] as const,
  runs: (id: number, page: number, pageSize: number, outcome?: string, startedAfter?: string) =>
    ["scans", id, "runs", { page, pageSize, outcome: outcome ?? null, startedAfter: startedAfter ?? null }] as const,
  runsCount: (id: number, outcome?: string, startedAfter?: string) =>
    ["scans", id, "runs", "count", { outcome: outcome ?? null, startedAfter: startedAfter ?? null }] as const,
  runResults: (id: number, runId: number) =>
    ["scans", id, "runs", runId, "results"] as const,
  results: (id: number, page: number, pageSize: number) =>
    ["scans", id, "results", { page, pageSize }] as const,
  allResults: (id: number) => ["scans", id, "results", "all"] as const,
};
