import { useState } from "react";
import {
  useAdminConfig, useAdminScan, useAdminScanAlerts, useAdminScanCartSummary, useAdminScanResults, useAdminScanRuns,
} from "../../hooks/useAdmin";
import { Spinner } from "../ui/Spinner";
import { Badge, type BadgeTone } from "../ui/Badge";
import { Tabs } from "../ui/Tabs";
import { ConfigCard } from "../scans/ConfigCard";
import { ResultCard } from "../scans/ResultCard";
import { outcomeLabel } from "../scans/RunHealthBar";
import { relativeTime, duration, dateRange, dateTime } from "../../lib/format";
import { runLogsUrl, scanLogsUrl } from "../../lib/grafana";
import { CartSummary } from "./CartSummary";
import type { AdminConfig, AdminScanDetail, RunOutcome } from "../../types";

const RECENT_RUNS_LIMIT = 10;
const PANEL = "rounded-[18px] border border-line bg-surface";
const LOGS_LINK = "font-semibold text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "results", label: "Results" },
  { id: "alerts", label: "Alerts" },
];

// Nothing open is still a check that went through, so it stays quiet.
function outcomeBadgeTone(outcome: RunOutcome | null): BadgeTone {
  switch (outcome) {
    case "success": return "good";
    case "error": return "warn";
    case "no_results": return "muted";
    default: return "info";
  }
}

function LogsLink({ href, children }: { href: string | null; children: string }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LOGS_LINK}>
      {children}
    </a>
  );
}

function RecentRuns({ scanId, config }: { scanId: number; config?: AdminConfig }) {
  const { data: runs, isLoading } = useAdminScanRuns(scanId, 1, RECENT_RUNS_LIMIT);
  return (
    <section className={PANEL}>
      <h3 className="px-5 pb-2 pt-4 text-[15px] font-bold text-ink">Recent runs</h3>
      {isLoading ? (
        <div className="px-5 pb-4"><Spinner className="h-4 w-4" /></div>
      ) : !runs?.length ? (
        <p className="px-5 pb-4 text-sm text-soft">No runs yet.</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {runs.map((r) => (
            <li key={r.id} className="px-5 py-2.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <span className="flex items-center gap-2.5">
                  <Badge tone={outcomeBadgeTone(r.outcome)}>{outcomeLabel(r.outcome)}</Badge>
                  <span className="font-code text-[12.5px] text-soft">{relativeTime(r.started_at)}</span>
                </span>
                <span className="flex items-center gap-4 font-code text-[12.5px] text-soft">
                  <span>{r.sites_found} site{r.sites_found === 1 ? "" : "s"}</span>
                  <span>{duration(r.started_at, r.finished_at)}</span>
                  {config && <LogsLink href={runLogsUrl(config, scanId, r)}>Logs</LogsLink>}
                </span>
              </div>
              {r.error_message && <p className="mt-1 break-words font-code text-xs text-warn">{r.error_message}</p>}
            </li>
          ))}
        </ul>
      )}
      {runs && runs.length === RECENT_RUNS_LIMIT && (
        <p className="border-t border-line px-5 py-2.5 text-xs text-soft">Showing the {RECENT_RUNS_LIMIT} most recent runs.</p>
      )}
    </section>
  );
}

function AutoHold({ scanId }: { scanId: number }) {
  const { data: summary } = useAdminScanCartSummary(scanId, 7);
  if (!summary) return null;
  return (
    <section className={`${PANEL} px-5 py-3.5`}>
      <CartSummary summary={summary} title="Auto-hold, last 7 days" />
    </section>
  );
}

function Results({ scanId }: { scanId: number }) {
  const { data: results, isLoading } = useAdminScanResults(scanId);
  if (isLoading) return <div className="flex justify-center py-6"><Spinner /></div>;
  if (!results?.length) return <p className="py-4 text-sm text-soft">No results yet.</p>;
  return (
    <div className={`${PANEL} divide-y divide-line overflow-hidden`}>
      {results.map((r) => <ResultCard key={r.id} result={r} showCart />)}
    </div>
  );
}

function Alerts({ scan }: { scan: AdminScanDetail }) {
  const { data: alerts, isLoading } = useAdminScanAlerts(scan.id);
  const channels = [scan.notify_via_email && "email", scan.notify_via_telegram && "Telegram"].filter(Boolean).join(" and ");
  return (
    <div className="space-y-2">
      {/* Only today's settings are known, not which channel each alert went by. */}
      <p className="text-[12.5px] text-soft">
        {channels ? `This scan alerts by ${channels} today.` : "This scan has alerts turned off."} Each site shows its latest alert.
      </p>
      {isLoading ? (
        <div className="flex justify-center py-6"><Spinner /></div>
      ) : !alerts?.length ? (
        <p className="py-2 text-sm text-soft">No alerts sent yet.</p>
      ) : (
        <ul className={`${PANEL} divide-y divide-line overflow-hidden`}>
          {alerts.map((a) => (
            <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm">
              <span className="min-w-0">
                <span className="font-bold text-ink">{a.site_name}</span>
                <span className="text-soft"> · {a.facility_name} · {dateRange(a.booking_date, a.booking_end_date)}</span>
              </span>
              {a.notified_at && (
                <span className="font-code text-[12.5px] text-soft" title={new Date(a.notified_at).toLocaleString()}>
                  sent {relativeTime(a.notified_at)} · {dateTime(a.notified_at)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AdminScanDetailPanel({ scanId }: { scanId: number }) {
  const { data: scan, isLoading, isError } = useAdminScan(scanId);
  const { data: config } = useAdminConfig();
  const [tab, setTab] = useState("overview");

  if (isLoading) return <div className="flex justify-center py-6"><Spinner /></div>;
  if (isError || !scan) return <p className="py-4 text-sm text-warn">Failed to load scan detail.</p>;

  const logs = config ? scanLogsUrl(config, scan.id) : null;
  return (
    <div className="space-y-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs label={`Scan #${scan.id}`} tabs={TABS} active={tab} onChange={setTab} />
        <LogsLink href={logs}>Logs in Grafana →</LogsLink>
      </div>
      {tab === "overview" && (
        <>
          <ConfigCard scan={scan} />
          {scan.auto_book && <AutoHold scanId={scan.id} />}
          <RecentRuns scanId={scan.id} config={config} />
        </>
      )}
      {tab === "results" && <Results scanId={scan.id} />}
      {tab === "alerts" && <Alerts scan={scan} />}
    </div>
  );
}
