import { usePauseScan, useResumeScan, useDeleteScan, useScanStats } from "../../hooks/useScans";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { scanTitle } from "../layout/ScanListItem";
import { relativeFuture } from "../../lib/format";
import { describeDatesShort } from "../../lib/describeSearch";
import { useScanPlaces } from "./scanPlaces";
import type { ScanTab } from "../../lib/scanRoutes";
import type { Scan } from "../../types/index";

/**
 * The top of a scan: where it watches (in the mono eyebrow), its name and dates, whether
 * it's watching and when it checks next. Pause and Edit sit on the right;
 * Delete only on the Settings tab, away from the everyday buttons.
 */
export function ScanDetailHeader({ scan, tab = "overview", onDeleted, onEdit }: {
  scan: Scan; tab?: ScanTab; onDeleted: () => void; onEdit: () => void;
}) {
  const pause = usePauseScan();
  const resume = useResumeScan();
  const del = useDeleteScan();
  const { data: stats } = useScanStats(scan.id);
  const places = useScanPlaces(scan);
  const dates = describeDatesShort(scan.search_windows, scan.nights);
  const isActive = scan.status === "active";

  async function onDelete() {
    if (!window.confirm(`Delete scan "${scanTitle(scan)}"? This removes all its history.`)) return;
    await del.mutateAsync(scan.id);
    onDeleted();
  }

  return (
    <header className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between md:gap-4">
      <div className="min-w-0">
        <p className="min-h-[16px] truncate font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-soft">
          {places.join(" · ")}
        </p>
        <h1 className="mb-1.5 mt-1 text-[28px] font-[780] leading-tight tracking-[-0.03em] text-ink">
          {/* The name keeps its own element, so the scan list and the tests can find it. */}
          <span>{scanTitle(scan)}</span>
          {dates && <span> · {dates}</span>}
        </h1>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {isActive ? (
            <Badge tone="good" live>Watching</Badge>
          ) : (
            <Badge tone="muted">{scan.status === "paused" ? "Paused" : "Completed"}</Badge>
          )}
          {isActive && stats?.next_run_at && (
            <span className="font-code text-[12.5px] text-soft">next check {relativeFuture(stats.next_run_at)}</span>
          )}
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        {tab === "settings" ? (
          <Button variant="danger" size="sm" disabled={del.isPending} onClick={onDelete}>Delete scan</Button>
        ) : (
          <>
            {isActive ? (
              <Button variant="chip" size="sm" disabled={pause.isPending} onClick={() => pause.mutate(scan.id)}>Pause</Button>
            ) : (
              <Button variant="chip" size="sm" disabled={resume.isPending} onClick={() => resume.mutate(scan.id)}>Resume</Button>
            )}
            <Button variant="chip" size="sm" onClick={onEdit}>Edit</Button>
          </>
        )}
      </div>
    </header>
  );
}
