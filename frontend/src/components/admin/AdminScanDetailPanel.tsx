import { useAdminScan, useAdminScanRuns } from "../../hooks/useAdmin";
import { Spinner } from "../ui/Spinner";
import { Badge, type BadgeTone } from "../ui/Badge";
import { ConfigCard } from "../scans/ConfigCard";
import { outcomeLabel } from "../scans/RunHealthBar";
import { relativeTime, duration } from "../../lib/format";
import type { RunOutcome } from "../../types";

const RECENT_RUNS_LIMIT = 10;

// Nothing open is still a check that went through, so it stays quiet.
function outcomeBadgeTone(outcome: RunOutcome | null): BadgeTone {
  switch (outcome) {
    case "success": return "good";
    case "error": return "warn";
    case "no_results": return "muted";
    default: return "info";
  }
}

export function AdminScanDetailPanel({ scanId }: { scanId: number }) {
  const { data: scan, isLoading, isError } = useAdminScan(scanId);
  const { data: runs, isLoading: runsLoading } = useAdminScanRuns(scanId, 1, RECENT_RUNS_LIMIT);

  if (isLoading) return <div className="flex justify-center py-6"><Spinner /></div>;
  if (isError || !scan) return <p className="py-4 text-sm text-warn">Failed to load scan detail.</p>;

  return (
    <div className="space-y-3 py-4">
      <ConfigCard scan={scan} />
      <section className="rounded-[18px] border border-line bg-surface">
        <h3 className="px-5 pb-2 pt-4 text-[15px] font-bold text-ink">Recent runs</h3>
        {runsLoading ? (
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
                  <span className="flex gap-4 font-code text-[12.5px] text-soft">
                    <span>{r.sites_found} site{r.sites_found === 1 ? "" : "s"}</span>
                    <span>{duration(r.started_at, r.finished_at)}</span>
                  </span>
                </div>
                {r.error_message && (
                  <p className="mt-1 break-words font-code text-xs text-warn">{r.error_message}</p>
                )}
              </li>
            ))}
          </ul>
        )}
        {runs && runs.length === RECENT_RUNS_LIMIT && (
          <p className="border-t border-line px-5 py-2.5 text-xs text-soft">
            Showing the {RECENT_RUNS_LIMIT} most recent runs.
          </p>
        )}
      </section>
    </div>
  );
}
