import { useState } from "react";
import { StatusDot } from "../ui/StatusDot";
import { Spinner } from "../ui/Spinner";
import { relativeTime, duration, dateRange, dateTime } from "../../lib/format";
import { outcomeLabel, outcomeTone } from "./RunHealthBar";
import { useRunResults } from "../../hooks/useRuns";
import type { ScanRun } from "../../types";

export function RunRow({ scanId, run }: { scanId: number; run: ScanRun }) {
  const [expanded, setExpanded] = useState(false);
  const canExpand = run.sites_found > 0;
  const { data: sites, isLoading } = useRunResults(scanId, run.id, expanded);

  return (
    <div className="px-[18px] py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <button
          type="button"
          disabled={!canExpand}
          aria-expanded={canExpand ? expanded : undefined}
          onClick={() => setExpanded((e) => !e)}
          className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-default"
        >
          <span aria-hidden className="w-3 text-faint">{canExpand ? (expanded ? "▾" : "▸") : ""}</span>
          <StatusDot tone={outcomeTone(run.outcome)} />
          <span className="text-[15px] font-bold text-ink">{outcomeLabel(run.outcome)}</span>
          <span className="font-code text-xs text-soft" title={new Date(run.started_at).toLocaleString()}>
            {relativeTime(run.started_at)} · {dateTime(run.started_at)}
          </span>
        </button>
        <div className="flex gap-4 pl-6 font-code text-xs text-soft">
          <span>{run.sites_found} site{run.sites_found === 1 ? "" : "s"}</span>
          <span>{duration(run.started_at, run.finished_at)}</span>
        </div>
      </div>

      {expanded && (
        <div className="mt-2 pl-[52px]">
          {isLoading ? (
            <Spinner className="h-4 w-4" />
          ) : sites && sites.length > 0 ? (
            <>
              <ul className="space-y-1">
                {sites.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-ink">
                      {s.site_name} · {s.facility_name} · {dateRange(s.booking_date, s.booking_end_date)}
                    </span>
                    <a href={s.booking_url} target="_blank" rel="noopener noreferrer"
                      className="shrink-0 font-semibold text-good hover:underline">Book →</a>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-faint">
                Sites first discovered in this run. Re-found sites aren't individually recorded (see ADR 007).
              </p>
            </>
          ) : (
            <p className="text-xs text-faint">{run.sites_found} sites found (all previously seen).</p>
          )}
        </div>
      )}

      {run.error_message && (
        <details className="mt-2 pl-[52px] text-sm text-warn">
          <summary className="cursor-pointer select-none font-semibold">Show details</summary>
          <pre className="mt-1 whitespace-pre-wrap break-words font-code text-xs">{run.error_message}</pre>
        </details>
      )}
    </div>
  );
}
