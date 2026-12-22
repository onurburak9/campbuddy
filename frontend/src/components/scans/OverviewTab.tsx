import { useScanStats, useScanDailyStats } from "../../hooks/useScans";
import { useScanRuns } from "../../hooks/useRuns";
import { useAllScanResults } from "../../hooks/useResults";
import { StatsRow } from "./StatsRow";
import { HEALTH_CHECKS, RunHealthBar } from "./RunHealthBar";
import { OpenSitePanel } from "./OpenSitePanel";
import { ConfigCard } from "./ConfigCard";
import { ScanMapCard } from "./ScanMapCard";
import { DailyTrends } from "./DailyTrends";
import type { Scan } from "../../types";

const TREND_DAYS = 14;

/**
 * The numbers, the last 30 checks, the newest open site to book, where the
 * scan looks, then the longer view: 14 days of graphs and the scan's configuration.
 */
export function OverviewTab({ scan, showCart = false }: { scan: Scan; showCart?: boolean }) {
  const { data: stats } = useScanStats(scan.id);
  const { data: runs = [] } = useScanRuns(scan.id, 1, HEALTH_CHECKS, undefined, undefined, {
    refetchInterval: stats?.total_runs === 0 ? 5000 : false,
  });
  const { data: results = [] } = useAllScanResults(scan.id);
  const { data: daily = [] } = useScanDailyStats(scan.id, TREND_DAYS);
  const openNow = results.filter((r) => r.is_available).length;

  return (
    <div className="space-y-3">
      <StatsRow
        checks={stats?.total_runs ?? 0}
        sitesFound={stats?.sites_found ?? 0}
        checksOk={stats?.success_rate ?? 0}
        openNow={openNow}
        inCart={showCart ? stats?.in_cart ?? 0 : undefined}
      />
      <RunHealthBar runs={runs} lastRunSeconds={stats?.last_run_duration_seconds} />
      <OpenSitePanel results={results} />
      <ScanMapCard scan={scan} results={results} />
      <section aria-labelledby="trends-title" className="pt-3">
        <h3 id="trends-title" className="mb-2 font-bold text-ink">Last {TREND_DAYS} days</h3>
        <DailyTrends days={daily} />
      </section>
      <div className="pt-3">
        <ConfigCard scan={scan} />
      </div>
    </div>
  );
}
