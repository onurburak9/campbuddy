import { cn } from "../../lib/cn";
import { StatusDot } from "../ui/StatusDot";
import { describeSearchShort } from "../../lib/describeSearch";
import { relativeTime } from "../../lib/format";
import { useNow } from "../../hooks/useNow";
import type { Scan, ScanStatus } from "../../types";

export function scanTitle(scan: Scan): string {
  return scan.name?.trim() || `${scan.provider} #${scan.rec_area_ids?.[0] ?? scan.id}`;
}

export function scanStatusTone(status: ScanStatus): "success" | "warning" | "neutral" {
  switch (status) {
    case "active": return "success";
    case "paused": return "warning";
    case "completed": return "neutral";
  }
}

/** A word for a scan that isn't watching, so the faint dot never carries the meaning alone. */
const IDLE_WORD: Partial<Record<ScanStatus, string>> = { paused: "paused", completed: "completed" };

export function ScanListItem({ scan, selected, onClick }: {
  scan: Scan; selected: boolean; onClick: () => void;
}) {
  const now = useNow(30_000);
  const summary = describeSearchShort(scan.search_windows, scan.nights, scan.weekends_only);
  const meta = [summary, IDLE_WORD[scan.status]].filter(Boolean).join(" · ");
  // Only a watching scan says when it last looked; an idle one says why it isn't.
  const checked = scan.status === "active" && scan.last_run_at
    ? `checked ${relativeTime(scan.last_run_at, now)}`
    : null;
  return (
    <button
      onClick={onClick}
      aria-current={selected ? "page" : undefined}
      className={cn(
        "flex w-full flex-col items-start gap-[3px] rounded-[14px] p-3 text-left transition-colors",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        selected ? "bg-listitem shadow-[inset_3px_0_0_var(--accent)]" : "hover:bg-raised"
      )}
    >
      <span className="flex min-w-0 max-w-full items-center gap-2">
        <StatusDot tone={scanStatusTone(scan.status)} />
        <span className="truncate text-[15px] font-bold text-ink">{scanTitle(scan)}</span>
      </span>
      {(meta || checked) && (
        <span className="text-[12.5px] leading-snug text-soft">
          {meta}
          {meta && checked && " · "}
          {checked && <span className="whitespace-nowrap font-code">{checked}</span>}
        </span>
      )}
    </button>
  );
}
