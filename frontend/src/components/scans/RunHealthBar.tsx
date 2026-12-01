import { cn } from "../../lib/cn";
import { clockTime, formatSeconds, relativeTime } from "../../lib/format";
import type { RunOutcome, ScanRun } from "../../types";

export function outcomeLabel(outcome: RunOutcome | null): string {
  switch (outcome) {
    case "success": return "Success";
    case "no_results": return "No Results";
    case "error": return "Error";
    default: return "Running";
  }
}

export function outcomeTone(outcome: RunOutcome | null): "success" | "warning" | "error" | "neutral" {
  switch (outcome) {
    case "success": return "success";
    case "no_results": return "warning";
    case "error": return "error";
    default: return "neutral";
  }
}

/** How many checks the strip shows. */
export const HEALTH_CHECKS = 30;

// A check that found nothing still went through; only an error failed.
const cellColor = (outcome: RunOutcome | null) =>
  outcome === "error" ? "bg-warn" : outcome == null ? "bg-faint" : "bg-good";

/**
 * Why a check failed, in plain words, when the error says so clearly.
 * Otherwise null: better to say nothing than to guess.
 */
export function failureReason(message: string | null): string | null {
  if (!message) return null;
  if (/timed? ?out|timeout/i.test(message)) return "Recreation.gov timed out";
  if (/\b429\b|too many requests|rate.?limit/i.test(message)) return "Recreation.gov asked us to slow down";
  if (/\b50[234]\b|service unavailable|bad gateway|maintenance/i.test(message)) return "Recreation.gov was down";
  return null;
}

/** One plain line about the failures in the strip, newest first in `runs`. */
export function healthNote(runs: ScanRun[], now?: Date): string {
  const failed = runs.filter((r) => r.outcome === "error");
  if (failed.length === 0) return runs.length === 1 ? "The check went through." : `All ${runs.length} checks went through.`;
  const reason = failureReason(failed[0].error_message);
  const at = `${clockTime(failed[0].started_at, now)}${reason ? ` (${reason})` : ""}`;
  const lastFailed = runs[0].outcome === "error";
  const next = lastFailed ? "We'll try again on the next run." : "We retried on the next run.";
  if (failed.length === 1) return `${lastFailed ? "The last check failed" : "One failed check"} at ${at}. ${next}`;
  return `${failed.length} failed checks, the last at ${at}. ${next}`;
}

/** The last 30 checks as a strip of cells, oldest on the left. */
export function RunHealthBar({ runs, lastRunSeconds }: { runs: ScanRun[]; lastRunSeconds?: number | null }) {
  const recent = runs.slice(0, HEALTH_CHECKS);
  const ordered = [...recent].reverse();
  return (
    <section aria-labelledby="health-title" className="rounded-[18px] border border-line bg-surface px-5 py-[18px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id="health-title" className="font-bold text-ink">
          {recent.length > 0 ? `Last ${recent.length} check${recent.length === 1 ? "" : "s"}` : "Checks"}
        </h3>
        {recent.length > 0 && (
          <span className="font-code text-xs text-soft">
            checked {relativeTime(recent[0].started_at)}
            {lastRunSeconds != null && ` · took ${formatSeconds(lastRunSeconds)}`}
          </span>
        )}
      </div>
      {recent.length === 0 ? (
        <p className="mt-1.5 text-[12.5px] text-soft">No checks yet. The first one runs soon after a scan starts.</p>
      ) : (
        <>
          <div className="mt-2.5 flex gap-1">
            {ordered.map((run) => (
              <span
                key={run.id}
                title={`${relativeTime(run.started_at)} · ${outcomeLabel(run.outcome)}`}
                className={cn("h-[22px] min-w-0 flex-1 rounded-md opacity-85", cellColor(run.outcome))}
              />
            ))}
          </div>
          <p className="mt-1.5 text-[12.5px] leading-snug text-soft">{healthNote(recent)}</p>
        </>
      )}
    </section>
  );
}
