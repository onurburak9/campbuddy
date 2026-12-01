import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { Badge } from "../ui/Badge";

/**
 * A collapsible group of results: a recreation area as its own panel, and the
 * campgrounds inside it (`indent`) as sections divided by hairlines.
 */
export function ResultGroupSection({
  title,
  subtitle,
  availableCount,
  goneCount,
  defaultOpen,
  indent,
  children,
}: {
  title: string;
  subtitle?: string;
  availableCount: number;
  goneCount: number;
  defaultOpen: boolean;
  indent?: boolean;
  children: ReactNode;
}) {
  return (
    <details
      open={defaultOpen}
      className={cn(
        "group",
        indent ? "border-t border-line first:border-t-0" : "overflow-hidden rounded-[18px] border border-line bg-surface",
      )}
    >
      <summary
        className={cn(
          "flex cursor-pointer list-none items-center gap-2 py-3 pr-[18px] transition-colors hover:bg-raised [&::-webkit-details-marker]:hidden",
          "focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus",
          indent ? "pl-7" : "pl-[18px]",
        )}
      >
        <span aria-hidden className="text-faint transition-transform group-open:rotate-90">›</span>
        <span className={cn("text-ink", indent ? "font-semibold" : "font-bold")}>{title}</span>
        {subtitle && <span className="text-xs text-faint">{subtitle}</span>}
        <span className="ml-auto flex gap-1.5">
          <Badge tone="good">{availableCount} open</Badge>
          {goneCount > 0 && <Badge tone="muted">{goneCount} gone</Badge>}
        </span>
      </summary>
      <div className={cn("divide-y divide-line border-t border-line", indent && "pl-4")}>{children}</div>
    </details>
  );
}
