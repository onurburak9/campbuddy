import { dateRange, formatInterval } from "../../lib/format";
import { describeSearch } from "../../lib/describeSearch";
import { EQUIPMENT_TYPE_LABELS } from "../../lib/equipmentTypes";
import { describeSitePreferences } from "../../lib/sitePreferences";
import { cn } from "../../lib/cn";
import { search } from "../../api/search";
import { useResolvedItems, useResolvedNames } from "../../hooks/useResolvedNames";
import { effectiveCoverage, pluralize, type AreaStatus } from "../../lib/coverage";
import { useAreaCoverage } from "./CoverageSummary";
import type { Scan } from "../../types";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function IdLinks({
  values,
  base,
  names,
  note,
}: {
  values: number[] | null | undefined;
  base: (id: number) => string;
  names: Map<number, string>;
  note?: (id: number) => { text: string; warn: boolean } | null;
}) {
  if (!values || !values.length) return <>—</>;
  return (
    <span className="inline-flex flex-wrap gap-x-2">
      {values.map((id) => {
        const name = names.get(id);
        const extra = note?.(id);
        return (
          <span key={id} className="whitespace-nowrap">
            <a
              href={base(id)}
              target="_blank"
              rel="noopener noreferrer"
              title={`ID ${id}`}
              className="text-good hover:underline"
            >
              {name ?? `#${id}`}
            </a>
            {extra && (
              <span className={cn("ml-1 text-xs", extra.warn ? "text-warn" : "text-faint")}>
                ({extra.text})
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

const AREA_URL = (id: number) => `https://www.recreation.gov/gateways/${id}`;
const CAMPGROUND_URL = (id: number) => `https://www.recreation.gov/camping/campgrounds/${id}`;
const CAMPSITE_URL = (id: number) => `https://www.recreation.gov/camping/campsites/${id}`;

function areaNote(status: AreaStatus | undefined): { text: string; warn: boolean } | null {
  if (!status || status.kind === "unknown") return null;
  if (status.kind === "full") return { text: `${status.coverage.covered.length} covered`, warn: false };
  if (status.kind === "narrowed") return { text: "narrowed", warn: false };
  return { text: "not scanned", warn: true };
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
      <span className="w-40 shrink-0 text-sm text-soft">{label}</span>
      <span className="text-sm text-ink">{children}</span>
    </div>
  );
}

export function ConfigCard({ scan }: { scan: Scan }) {
  const notifs =
    [
      scan.notify_via_email ? "Email" : null,
      scan.notify_via_telegram ? "Telegram" : null,
      scan.notify_on_new_only ? "New only" : null,
    ]
      .filter(Boolean)
      .join(" · ") || "None";
  const searchSummary = describeSearch(
    scan.search_windows,
    scan.nights,
    scan.weekends_only,
    scan.days_of_week ?? [],
  );

  const recAreaNames = useResolvedNames(scan.rec_area_ids ?? [], search.resolveRecreationAreas);
  const campgroundNames = useResolvedNames(scan.campground_ids ?? [], search.resolveCampgrounds);
  const campsiteItems = useResolvedItems(scan.campsite_ids ?? [], search.resolveCampsites);
  const campsiteNames = new Map((campsiteItems ?? []).map((c) => [c.id, c.name]));

  const areaCoverage = useAreaCoverage(scan.rec_area_ids ?? []);
  const coverage = effectiveCoverage(
    {
      recAreaIds: scan.rec_area_ids ?? [],
      campgroundIds: scan.campground_ids ?? [],
      campsites: (scan.campsite_ids ?? []).map((id) => ({
        id,
        campgroundId: campsiteItems?.find((c) => c.id === id)?.campground_id ?? null,
      })),
    },
    areaCoverage.byArea,
  );
  const skippedCampgrounds = new Set(coverage.skippedCampgroundIds);
  const partlySkipped =
    skippedCampgrounds.size > 0 || [...coverage.areas.values()].some((a) => a.kind === "skipped");

  return (
    <div className="rounded-[18px] border border-line bg-surface px-[22px] py-5">
      <h3 className="mb-3 text-[17px] font-bold text-ink">Configuration</h3>
      {coverage.level && coverage.count !== null && (
        <p data-testid="config-coverage" className="mb-1 text-sm text-soft">
          Polls {pluralize(coverage.count, coverage.level)}
        </p>
      )}
      {partlySkipped && (
        <p role="status" className="mb-3 rounded-xl bg-warn-bg px-3 py-2 text-sm text-warn">
          Part of this scan isn't scanned: the most specific level you picked replaces the broader ones. Edit it in
          Settings, or make a separate scan.
        </p>
      )}
      {searchSummary && (
        <p data-testid="config-search-summary" className="mb-3 text-sm font-semibold text-good">
          {searchSummary}
        </p>
      )}
      <div className="space-y-2">
        <Row label="Provider">{scan.provider}</Row>
        <Row label="Recreation areas">
          <IdLinks values={scan.rec_area_ids} base={AREA_URL} names={recAreaNames} note={(id) => areaNote(coverage.areas.get(id))} />
        </Row>
        <Row label="Campgrounds">
          <IdLinks
            values={scan.campground_ids}
            base={CAMPGROUND_URL}
            names={campgroundNames}
            note={(id) => (skippedCampgrounds.has(id) ? { text: "not scanned", warn: true } : null)}
          />
        </Row>
        <Row label="Campsites"><IdLinks values={scan.campsite_ids} base={CAMPSITE_URL} names={campsiteNames} /></Row>
        <Row label="Search ranges">
          <span className="flex flex-wrap gap-1.5">
            {scan.search_windows.map((w, i) => (
              <span
                key={i}
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs",
                  w.expired
                    ? "bg-muted-bg text-faint line-through"
                    : "bg-muted-bg text-soft",
                )}
              >
                {dateRange(w.start_date, w.end_date)}
                {w.expired && <span className="ml-1 no-underline">expired</span>}
              </span>
            ))}
          </span>
        </Row>
        <Row label="Nights">{scan.nights}</Row>
        <Row label="Days of week">
          {scan.days_of_week && scan.days_of_week.length ? (
            <span className="flex flex-wrap gap-1">
              {DAYS.map((d, i) => (
                <span key={d} className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-semibold",
                  scan.days_of_week!.includes(i)
                    ? "bg-on-bg text-on-fg"
                    : "bg-muted-bg text-faint",
                )}>
                  {d}
                </span>
              ))}
            </span>
          ) : (
            "Any"
          )}
        </Row>
        <Row label="Weekends only">{scan.weekends_only ? "Yes" : "No"}</Row>
        <Row label="Equipment">
          {scan.equipment_types && scan.equipment_types.length
            ? scan.equipment_types.map((t) => EQUIPMENT_TYPE_LABELS[t]).join(", ")
            : "Any"}
        </Row>
        <Row label="Site">{describeSitePreferences(scan.site_preferences)}</Row>
        <Row label="Polling">every {formatInterval(scan.polling_interval)}</Row>
        <Row label="Notifications">{notifs}</Row>
      </div>
    </div>
  );
}
