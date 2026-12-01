import { Fragment, useState } from "react";
import { useAdminScans, useAdminPauseScan, useAdminResumeScan, useAdminDeleteScan } from "../../hooks/useAdmin";
import { Spinner } from "../ui/Spinner";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { maskEmail } from "../../lib/format";
import { cn } from "../../lib/cn";
import { AdminScanDetailPanel } from "./AdminScanDetailPanel";
import { MONO, TABLE, TD, TH, shortDate } from "./adminTable";
import type { ScanStatus } from "../../types";

function StatusBadge({ status }: { status: ScanStatus }) {
  if (status === "active") return <Badge tone="good">Watching</Badge>;
  return <Badge tone="muted">{status === "paused" ? "Paused" : "Completed"}</Badge>;
}

export function AdminScansTab() {
  const { data: scans, isLoading, isError } = useAdminScans();
  const pause = useAdminPauseScan();
  const resume = useAdminResumeScan();
  const del = useAdminDeleteScan();
  const [expandedId, setExpandedId] = useState<number | null>(null);

  if (isLoading) return <div className="flex justify-center p-8"><Spinner /></div>;
  if (isError) return <p className="p-6 text-sm text-warn">Failed to load scans.</p>;
  if (!scans?.length) return <p className="p-6 text-sm text-soft">No scans found.</p>;

  async function onDelete(id: number, name: string | null) {
    if (!window.confirm(`Delete scan "${name ?? `#${id}`}"? This removes all its history.`)) return;
    try {
      await del.mutateAsync(id);
    } catch {
      // surfaced via the error banner below
    }
  }

  return (
    <>
      {(pause.isError || resume.isError || del.isError) && (
        <p role="alert" className="border-b border-line bg-warn-bg px-4 py-2 text-sm text-warn">
          Action failed. Please try again.
        </p>
      )}
      <table className={TABLE}>
        <thead>
          <tr>
            <th className={cn(TH, "w-10 px-2")}><span className="sr-only">Details</span></th>
            <th className={TH}>Owner</th>
            <th className={TH}>Scan</th>
            <th className={TH}>Status</th>
            <th className={TH}>Created</th>
            <th className={TH}><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {scans.map((s) => {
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
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                        className={cn("h-4 w-4 transition-transform", expanded && "rotate-90")}
                      >
                        <path d="m9 6 6 6-6 6" />
                      </svg>
                    </button>
                  </td>
                  <td className={cn(TD, "font-bold")}>{maskEmail(s.user_email)}</td>
                  <td className={TD}>{s.name ?? `#${s.id}`}</td>
                  <td className={TD}><StatusBadge status={s.status} /></td>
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
                    <td colSpan={6} className="border-t border-line px-4 md:px-6">
                      <AdminScanDetailPanel scanId={s.id} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
