import { Badge } from "../ui/Badge";
import { buttonClasses } from "../ui/Button";
import { cn } from "../../lib/cn";
import { dateRange, nightsBetween, openFor, relativeTime, sentenceCase } from "../../lib/format";
import type { ScanResult } from "../../types";

/**
 * One opening, as a row in a results panel. An open site gets the one thing to
 * do, booking it; a gone one fades. Cart states only show for admins with
 * auto-hold (`showCart`).
 */
export function ResultCard({ result, showCart = false }: { result: ScanResult; showCart?: boolean }) {
  const open = result.is_available;
  const nights = nightsBetween(result.booking_date, result.booking_end_date);
  return (
    <div
      data-testid="result-row"
      className={cn(
        "grid grid-cols-1 gap-3 px-[18px] py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3.5",
        !open && "opacity-55",
      )}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-base font-[750] text-ink">{result.site_name}</p>
          {open ? <Badge tone="good">Open now</Badge> : <Badge tone="muted">Gone</Badge>}
          {showCart &&
            (result.cart_added ? (
              <Badge tone="info">In cart</Badge>
            ) : result.cart_error ? (
              // A recorded reason means we tried and failed, which is different
              // from never having attempted it.
              <span title={result.cart_error}>
                <Badge tone="warn">Cart failed</Badge>
              </span>
            ) : (
              <Badge tone="muted">Not in cart</Badge>
            ))}
        </div>
        <p className="mt-[3px] text-[13.5px] leading-snug text-soft">
          {result.facility_name} · {dateRange(result.booking_date, result.booking_end_date)}
          {nights > 0 && ` · ${nights} night${nights === 1 ? "" : "s"}`} · {sentenceCase(result.campsite_type)}
        </p>
        <p className="mt-1 font-code text-xs text-faint">
          {open
            ? `first seen ${relativeTime(result.first_seen_at)}${result.notified ? " · notified" : ""}`
            : `open for ${openFor(result.first_seen_at, result.last_seen_at)} · last seen ${relativeTime(result.last_seen_at)}`}
          {" · "}
          <span>#{result.campsite_id}</span>
        </p>
      </div>
      {open ? (
        <a
          href={result.booking_url}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClasses({ className: "justify-center" })}
        >
          Book on Recreation.gov →
        </a>
      ) : (
        <span className="text-[12.5px] text-soft">Someone else booked it</span>
      )}
    </div>
  );
}

/** A panel of result rows with hairlines between them. */
export function ResultRows({ children }: { children: React.ReactNode }) {
  return (
    <div className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface">{children}</div>
  );
}
