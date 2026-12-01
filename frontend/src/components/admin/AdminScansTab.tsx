import { Fragment, useMemo, useState } from "react";
import {
  useAdminScans, useAdminPauseScan, useAdminResumeScan, useAdminDeleteScan, useAdminCartSummary,
} from "../../hooks/useAdmin";
import { Spinner } from "../ui/Spinner";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { ChoiceChip } from "../ui/ChoiceChip";
import { maskEmail, relativeFuture, relativeTime } from "../../lib/format";
import { cn } from "../../lib/cn";
import { AdminScanDetailPanel } from "./AdminScanDetailPanel";
import { CartSummary } from "./CartSummary";
import { UserId } from "./UserId";
import { MONO, TABLE, TABLE_PANEL, TD, TH, shortDate } from "./adminTable";
import type { AdminScan, ScanStatus } from "../../types";

type Show = "all" | "watching" | "failing" | "paused";

const SHOW: { value: Show; label: string; keep: (s: AdminScan) => boolean }[] = [
  { value: "all", label: "All", keep: () => true },
  { value: "watching", label: "Watching", keep: (s) => s.status === "active" },
  { value: "failing", label: "Failing", keep: (s) => s.failing },
  { value: "paused", label: "Paused", keep: (s) => s.status === "paused" },
];

function StatusBadge({ status }: { status: ScanStatus }) {
  if (status === "active") return <Badge tone="good">Watching</Badge>;
  return <Badge tone="muted">{status === "paused" ? "Paused" : "Completed"}</Badge>;
}

/** Auto-hold across every scan today, when any scan uses it. */
function AutoHoldToday() {
  const { data: summary } = useAdminCartSummary(1);
  if (!summary) return null;
  return (
    <div className="rounded-[18px] border border-line bg-surface px-5 py-3.5">
      <CartSummary summary={summary} title="Auto-hold today" />
    </div>
  );
}

export function AdminScansTab({ ownerId = null, onFilterOwner, onClearOwner }: {
  /** Show only this user's scans. */
  ownerId?: number | null;
  onFilterOwner?: (userId: number) => void;
  onClearOwner?: () => void;
}) {
  const { data: scans, isLoading, isError } = useAdminScans();
  const pause = useAdminPauseScan();
  const resume = useAdminResumeScan();
  const del = useAdminDeleteScan();
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [show, setShow] = useState<Show>("all");

  // Failing scans first; otherwise newest first, as the API sends them.
  const rows = useMemo(() => {
    const keep = SHOW.find((o) => o.value === show)!.keep;
    return (scans ?? [])
      .filter((s) => (ownerId == null || s.user_id === ownerId) && keep(s))
      .sort((a, b) => Number(b.failing) - Number(a.failing));
  }, [scans, ownerId, show]);

  if (isLoading) return <div className={TABLE_PANEL}><div className="flex justify-center p-8"><Spinner /></div></div>;
  if (isError) return <div className={TABLE_PANEL}><p className="p-6 text-sm text-warn">Failed to load scans.</p></div>;
  if (!scans?.length) return <div className={TABLE_PANEL}><p className="p-6 text-sm text-soft">No scans found.</p></div>;

  async function onDelete(id: number, name: string | null) {
    if (!window.confirm(`Delete scan "${name ?? `#${id}`}"? This removes all its history.`)) return;
    try {
      await del.mutateAsync(id);
    } catch {
      // surfaced via the error banner below
    }
  }

  const failingCount = scans.filter((s) => s.failing).length;

  return (
    <div className="space-y-3">
      {scans.some((s) => s.auto_book) && <AutoHoldToday />}
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Show scans" className="flex flex-wrap gap-2">
          {SHOW.map((o) => (
            <ChoiceChip key={o.value} selected={show === o.value} onClick={() => setShow(o.value)}>
              {o.value === "failing" && failingCount > 0 ? `${o.label} (${failingCount})` : o.label}
            </ChoiceChip>
          ))}
        </div>
        {ownerId != null && (
          <button
            type="button"
            onClick={onClearOwner}
            aria-label={`Clear the filter for user #${ownerId}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-on-bg px-3.5 py-[7px] font-code text-[13px] font-semibold text-on-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            user #{ownerId} <span aria-hidden>×</span>
          </button>
        )}
      </div>

      <div className={TABLE_PANEL}>
        {(pause.isError || resume.isError || del.isError) && (
          <p role="alert" className="border-b border-line bg-warn-bg px-4 py-2 text-sm text-warn">
            Action failed. Please try again.
          </p>
        )}
        {rows.length === 0 ? (
          <p className="p-6 text-sm text-soft">No scans match.</p>
        ) : (
          <table className={cn(TABLE, "min-w-[900px]")}>
            <thead>
              <tr>
                <th className={cn(TH, "w-10 px-2")}><span className="sr-only">Details</span></th>
                <th className={TH}>Owner</th>
                <th className={TH}>Scan</th>
                <th className={TH}>Status</th>
                <th className={TH}>Last run</th>
                <th className={TH}>Checks ok · 24h</th>
                <th className={TH}>Next check</th>
                <th className={TH}>Created</th>
                <th className={TH}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const expanded = expandedId === s.id;
                return (
                  <Fragment key={s.id}>
                    <tr className={cn(expanded && "bg-raised")}>
                      <td className={cn(TD, "px-2")}>
                        <button
                          type="button"
                          aria-expanded={expanded}
                          aria-label={`${expanded ? "Collapse" : "Expand"} details for ${s.name ?? `#${s.id}`}`}
                          onClick={() => setExpandedId(expanded ? null : s.id)}
                          className="flex h-7 w-7 items-center justify-center rounded-full text-soft hover:bg-muted-bg hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"
                            strokeLinejoin="round" aria-hidden="true" className={cn("h-4 w-4 transition-transform", expanded && "rotate-90")}>
                            <path d="m9 6 6 6-6 6" />
                          </svg>
                        </button>
                      </td>
                      <td className={cn(TD, "whitespace-nowrap")}>
                        <span className="font-bold">{maskEmail(s.user_email)}</span>
                        <span className="text-soft"> · </span>
                        <UserId id={s.user_id} onClick={onFilterOwner} />
                      </td>
                      <td className={TD}>{s.name ?? `#${s.id}`}</td>
                      <td className={TD}>
                        <span className="flex flex-wrap gap-1.5">
                          <StatusBadge status={s.status} />
                          {s.failing && <Badge tone="warn">Failing</Badge>}
                        </span>
                      </td>
                      <td className={cn(TD, MONO)}>{s.last_run_at ? relativeTime(s.last_run_at) : "—"}</td>
                      <td className={cn(TD, MONO, s.failing && "text-warn")}>
                        {s.checks_ok_24h == null ? "—" : `${s.checks_ok_24h}%`}
                      </td>
                      <td className={cn(TD, MONO)}>{s.next_run_at ? relativeFuture(s.next_run_at) : "—"}</td>
                      <td className={cn(TD, MONO)}>{shortDate(s.created_at)}</td>
                      <td className={TD}>
                        <div className="flex justify-end gap-2">
                          {s.status === "active" ? (
                            <Button variant="chip" size="sm" disabled={pause.isPending && pause.variables === s.id} onClick={() => pause.mutate(s.id)}>Pause</Button>
                          ) : s.status === "paused" ? (
                            <Button variant="chip" size="sm" disabled={resume.isPending && resume.variables === s.id} onClick={() => resume.mutate(s.id)}>Resume</Button>
                          ) : null}
                          <Button variant="danger" size="sm" disabled={del.isPending && del.variables === s.id} onClick={() => onDelete(s.id, s.name)}>Delete</Button>
                        </div>
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="bg-raised">
                        <td colSpan={9} className="border-t border-line px-4 md:px-6">
                          <AdminScanDetailPanel scanId={s.id} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
