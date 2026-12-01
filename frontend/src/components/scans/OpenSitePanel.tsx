import { buttonClasses } from "../ui/Button";
import { dateRange, relativeTime, sentenceCase } from "../../lib/format";
import type { ScanResult } from "../../types";

/** The newest open site, with the one thing to do: book it on Recreation.gov. */
export function OpenSitePanel({ results }: { results: ScanResult[] }) {
  const open = results
    .filter((r) => r.is_available)
    .sort((a, b) => b.first_seen_at.localeCompare(a.first_seen_at));
  if (open.length === 0) return null;
  const [site, ...more] = open;
  return (
    <section
      aria-label="Open now"
      className="flex flex-col gap-3 rounded-[18px] border border-line bg-surface px-5 py-[18px] sm:flex-row sm:items-center sm:gap-4"
    >
      <div className="min-w-0 flex-1">
        <p className="font-bold text-ink">
          {site.site_name} opened {relativeTime(site.first_seen_at)}
        </p>
        <p className="mt-0.5 text-[12.5px] leading-snug text-soft">
          {site.facility_name} · {dateRange(site.booking_date, site.booking_end_date)} · {sentenceCase(site.campsite_type)}
        </p>
        {more.length > 0 && (
          <p className="mt-0.5 text-[12.5px] text-soft">
            {more.length} more open now, on the Results tab.
          </p>
        )}
      </div>
      <a
        href={site.booking_url}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClasses({ className: "shrink-0 justify-center" })}
      >
        Book on Recreation.gov →
      </a>
    </section>
  );
}
