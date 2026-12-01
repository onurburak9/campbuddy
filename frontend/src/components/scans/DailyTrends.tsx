import type { ReactNode } from "react";
import type { DailyStatsBucket } from "../../types";

function dayLabel(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// Matches /stats: no_results is a healthy run, only errors count against it.
export function successRate(bucket: DailyStatsBucket): number | null {
  if (bucket.runs === 0) return null;
  return Math.round(((bucket.successes + bucket.no_results) / bucket.runs) * 100);
}

function pct(value: number, max: number): string {
  return `${max > 0 ? (value / max) * 100 : 0}%`;
}

function Chart({ title, summary, days, children }: {
  title: string; summary: string; days: DailyStatsBucket[]; children: ReactNode;
}) {
  return (
    <div className="rounded-[18px] border border-line bg-surface px-[18px] py-4">
      {/* Stacked, so a long title can't push one chart's bars below the others'. */}
      <div className="mb-2.5">
        <p className="font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-soft">{title}</p>
        <p className="mt-0.5 font-code text-xs text-soft">{summary}</p>
      </div>
      <div role="img" aria-label={`${title}: ${summary}`} className="flex h-20 items-end gap-0.5">
        {children}
      </div>
      {days.length > 0 && (
        <div className="mt-1.5 flex justify-between font-code text-[10px] text-faint">
          <span>{dayLabel(days[0].date)}</span>
          <span>{dayLabel(days[days.length - 1].date)}</span>
        </div>
      )}
    </div>
  );
}

function Column({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div title={title} className="flex h-full flex-1 flex-col-reverse overflow-hidden rounded bg-muted-bg">
      {children}
    </div>
  );
}

export function DailyTrends({ days }: { days: DailyStatsBucket[] }) {
  const maxRuns = Math.max(0, ...days.map((d) => d.runs));
  const maxNew = Math.max(0, ...days.map((d) => d.new_sites));
  const totalRuns = days.reduce((sum, d) => sum + d.runs, 0);
  const totalHealthy = days.reduce((sum, d) => sum + d.successes + d.no_results, 0);
  const totalNew = days.reduce((sum, d) => sum + d.new_sites, 0);
  const overallRate = totalRuns > 0 ? `${Math.round((totalHealthy / totalRuns) * 100)}% overall` : "no runs";

  return (
    <div className="grid gap-3 md:grid-cols-3">
      <Chart title="Runs / day" summary={`${totalRuns} total`} days={days}>
        {days.map((d) => (
          <Column
            key={d.date}
            title={`${dayLabel(d.date)} · ${d.runs} runs (${d.successes} success, ${d.no_results} no results, ${d.errors} errors)`}
          >
            {/* Found sites, went through with nothing found, failed. */}
            <span className="bg-good" style={{ height: pct(d.successes, maxRuns) }} />
            <span className="bg-good opacity-40" style={{ height: pct(d.no_results, maxRuns) }} />
            <span className="bg-warn" style={{ height: pct(d.errors, maxRuns) }} />
          </Column>
        ))}
      </Chart>
      <Chart title="Success rate / day" summary={overallRate} days={days}>
        {days.map((d) => {
          const rate = successRate(d);
          return (
            <Column key={d.date} title={`${dayLabel(d.date)} · ${rate == null ? "no runs" : `${rate}%`}`}>
              {rate != null && <span className="bg-good" style={{ height: `${rate}%` }} />}
            </Column>
          );
        })}
      </Chart>
      <Chart title="New sites / day" summary={`${totalNew} total`} days={days}>
        {days.map((d) => (
          <Column key={d.date} title={`${dayLabel(d.date)} · ${d.new_sites} new sites`}>
            <span className="bg-info" style={{ height: pct(d.new_sites, maxNew) }} />
          </Column>
        ))}
      </Chart>
    </div>
  );
}
