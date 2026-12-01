import { useId, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { search, type AreaCoverage, type CoverageCampground } from "../../api/search";
import { isDayUse, pluralize, type AreaStatus, type EffectiveCoverage } from "../../lib/coverage";
import { cn } from "../../lib/cn";

export const CAMPGROUND_URL = (id: number) => `https://www.recreation.gov/camping/campgrounds/${id}`;

/** Coverage for each selected area, keyed by area id; undefined until loaded. */
export function useAreaCoverage(recAreaIds: number[]) {
  const ids = [...new Set(recAreaIds)].sort((a, b) => a - b);
  const query = useQuery({
    queryKey: ["area-coverage", ids],
    queryFn: () => search.coverage(ids),
    enabled: ids.length > 0,
    staleTime: 60 * 60 * 1000,
    // Adding an area changes the key; keep showing the areas already loaded
    // (and any list the user opened) until the new response arrives.
    placeholderData: keepPreviousData,
  });
  const byArea = query.data ? new Map<number, AreaCoverage>(query.data.map((a) => [a.rec_area_id, a])) : undefined;
  return { byArea, isLoading: query.isLoading && ids.length > 0, isError: query.isError };
}

const ROW = "rounded-md px-3 py-2 text-sm";
const NEUTRAL = "bg-sand-100 text-stone-700 dark:bg-[#222] dark:text-[#CCC]";
const INFO = "bg-forest-50 text-forest-800 dark:bg-forest-900/30 dark:text-forest-300";
const WARN = "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300";

function ToggleList({ summary, children, testId }: { summary: React.ReactNode; children: React.ReactNode; testId: string }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <div className={cn(ROW, NEUTRAL)} data-testid={testId}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-left"
      >
        <span>{summary}</span>
        <span className="whitespace-nowrap text-sm font-semibold text-forest-700 dark:text-forest-400">
          {open ? "Hide list ▾" : "Show list ▸"}
        </span>
      </button>
      {open && <div id={listId}>{children}</div>}
    </div>
  );
}

function NameColumns({ items, link }: { items: CoverageCampground[]; link: boolean }) {
  return (
    <ul className="mt-2 columns-1 gap-6 sm:columns-2">
      {items.map((c) => (
        <li key={c.id} className="break-inside-avoid py-0.5">
          {link ? (
            <a href={CAMPGROUND_URL(c.id)} target="_blank" rel="noopener noreferrer"
              className="text-forest-700 hover:underline dark:text-forest-400">{c.name}</a>
          ) : (
            c.name
          )}
          {isDayUse(c.name) && (
            <span
              title="Polled, but its day-use sites are never reported as campsites"
              className="ml-1.5 whitespace-nowrap rounded-full bg-white px-1.5 py-0.5 text-xs text-stone-500 dark:bg-[#1A1A1A] dark:text-[#888]"
            >
              day use
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function narrowedText(status: Extract<AreaStatus, { kind: "narrowed" }>, campgroundNames: Map<number, string>) {
  if (status.to === "campsite") return `Narrowed to ${pluralize(status.ids.length, "campsite")} below`;
  return `Narrowed to ${status.ids.map((id) => campgroundNames.get(id) ?? `#${id}`).join(", ")}`;
}

/** The coverage lines under one selected Recreation Area. */
export function AreaCoverageRows({
  areaName,
  status,
  campgroundNames,
}: {
  areaName: string;
  status: AreaStatus;
  campgroundNames: Map<number, string>;
}) {
  if (status.kind === "unknown") return null;
  if (status.kind === "skipped") {
    return (
      <p className={cn(ROW, WARN)} role="status" data-testid="area-skipped">
        <strong className="font-semibold">Not scanned.</strong> None of your picked campgrounds or campsites are in{" "}
        {areaName}. Remove it, or make a separate scan for it.
      </p>
    );
  }
  if (status.kind === "narrowed") {
    return <p className={cn(ROW, INFO)} data-testid="area-narrowed">{narrowedText(status, campgroundNames)}</p>;
  }
  const { covered, not_monitored } = status.coverage;
  return (
    <div className="space-y-1.5">
      <ToggleList testId="area-covered" summary={<strong className="font-semibold">Covers {pluralize(covered.length, "reservable campground")}</strong>}>
        <NameColumns items={covered} link />
      </ToggleList>
      {not_monitored.length > 0 && (
        <ToggleList
          testId="area-not-monitored"
          summary={<><strong className="font-semibold">{not_monitored.length} not monitored:</strong> first-come-first-served or not bookable online</>}
        >
          <NameColumns items={not_monitored} link={false} />
        </ToggleList>
      )}
    </div>
  );
}

/** One block per selected area, placed under the Recreation Areas field. */
export function AreaCoverageList({
  areas,
  coverage,
  campgroundNames,
  isLoading,
  isError,
}: {
  areas: { id: number; name: string }[];
  coverage: EffectiveCoverage;
  campgroundNames: Map<number, string>;
  isLoading: boolean;
  isError: boolean;
}) {
  if (!areas.length) return null;
  if (isLoading) return <p className="text-sm text-stone-500 dark:text-[#888]">Checking which campgrounds this covers…</p>;
  if (isError) return <p className="text-sm text-stone-500 dark:text-[#888]">Couldn't load campground coverage right now.</p>;
  return (
    <div className="space-y-3" data-testid="area-coverage">
      {areas.map((area) => {
        const status = coverage.areas.get(area.id) ?? { kind: "unknown" as const };
        if (status.kind === "unknown") return null;
        return (
          <div key={area.id} className="space-y-1.5">
            {areas.length > 1 && <p className="text-xs font-medium text-stone-500 dark:text-[#888]">{area.name}</p>}
            <AreaCoverageRows areaName={area.name} status={status} campgroundNames={campgroundNames} />
          </div>
        );
      })}
    </div>
  );
}

export function SkippedCampgrounds({ names }: { names: string[] }) {
  if (!names.length) return null;
  return (
    <p className={cn(ROW, WARN)} role="status" data-testid="campgrounds-skipped">
      <strong className="font-semibold">Not scanned: {names.join(", ")}.</strong> You picked campsites, so only the
      picked campsites are scanned.
    </p>
  );
}

/** "This scan polls N …", plus the rule whenever a pick replaced a broader level. */
export function CoverageTotal({ coverage, showRule }: { coverage: EffectiveCoverage; showRule: boolean }) {
  if (coverage.level === null) return null;
  return (
    <div className="space-y-1.5 border-t border-sand-200 pt-3 dark:border-[#222]" data-testid="coverage-total">
      {showRule && (
        <p className="text-sm text-stone-500 dark:text-[#888]">The most specific level you pick is what gets scanned.</p>
      )}
      {coverage.count !== null && (
        <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-stone-600 dark:text-[#AAA]">
          This scan polls
          <span className="font-display text-xl font-semibold text-stone-900 dark:text-[#EEE]">
            {pluralize(coverage.count, coverage.level)}
          </span>
        </p>
      )}
    </div>
  );
}
