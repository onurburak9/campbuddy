import { useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import { SearchSelect } from "../ui/SearchSelect";
import { Badge } from "../ui/Badge";
import { Toggle } from "../ui/Toggle";
import { PROVIDERS } from "../../types";
import { search } from "../../api/search";
import { CURATED_RECREATION_AREA_IDS } from "../../lib/curatedPlaces";
import type { RecreationAreaResult, CampgroundResult, CampsiteResult } from "../../api/search";
import { effectiveCoverage, type CoverageSelection } from "../../lib/coverage";
import { WizardMap } from "./WizardMap";
import { AreaCoverageList, CoverageTotal, SkippedCampgrounds, useAreaCoverage } from "./CoverageSummary";
import type { ScanFormState, SelectedItem, Setter } from "./useScanFormState";
import { formatInterval } from "../../lib/format";

// SearchSelect's generic is inferred as SelectedItem (id/name only) from the
// selected/onChange contract, but at runtime the results here always come
// straight from search.recreationAreas()/campgrounds(), so the fuller shape
// is safe to assume for display purposes.
function RecreationAreaResultRow({ item }: { item: SelectedItem }) {
  const full = item as unknown as RecreationAreaResult;
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate font-medium text-ink">{full.name}</p>
        <p className="truncate text-xs text-soft">
          ID {full.id}{full.type && ` · ${full.type}`}
        </p>
      </div>
      {full.state && <Badge tone="muted" dot={false}>{full.state}</Badge>}
    </div>
  );
}

function CampgroundResultRow({ item }: { item: SelectedItem }) {
  const full = item as unknown as CampgroundResult;
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate font-medium text-ink">{full.name}</p>
        <p className="truncate text-xs text-soft">{full.recreation_area}</p>
      </div>
      <Badge tone="muted" dot={false}>ID {full.id}</Badge>
    </div>
  );
}

const POLLING_OPTIONS = [
  { value: "300", label: "5 min" },
  { value: "900", label: "15 min" },
  { value: "1800", label: "30 min" },
  { value: "2700", label: "45 min" },
  { value: "3600", label: "1 hour" },
  { value: "7200", label: "2 hours" },
  { value: "21600", label: "6 hours" },
];

export function ProviderSitesFields({ state, set }: { state: ScanFormState; set: Setter }) {
  const resolvedRecAreaIds = useResolveFallbackLabels(state.recAreaIds, search.resolveRecreationAreas, (items) => set("recAreaIds", items));
  const resolvedCampgroundIds = useResolveFallbackLabels(state.campgroundIds, search.resolveCampgrounds, (items) => set("campgroundIds", items));
  const resolvedCampsiteIds = useResolveFallbackLabels(state.campsiteIds, search.resolveCampsites, (items) => set("campsiteIds", items));

  const { data: curatedRecAreas } = useQuery({
    queryKey: ["curated-recreation-areas", CURATED_RECREATION_AREA_IDS],
    queryFn: () => search.resolveRecreationAreas(CURATED_RECREATION_AREA_IDS),
    staleTime: Infinity,
  });

  const recAreaIds = resolvedRecAreaIds.map((i) => i.id);
  const campgroundIds = resolvedCampgroundIds.map((i) => i.id);

  const areaCoverage = useAreaCoverage(recAreaIds);
  const selection: CoverageSelection = {
    recAreaIds,
    campgroundIds,
    // Picked campsites carry campground_id once they come from search/resolve;
    // "ID n" placeholders don't yet, and stay unknown until resolved.
    campsites: resolvedCampsiteIds.map((i) => ({
      id: i.id,
      campgroundId: (i as Partial<CampsiteResult>).campground_id ?? null,
    })),
  };
  const coverage = effectiveCoverage(selection, areaCoverage.byArea);
  const campgroundNames = new Map(resolvedCampgroundIds.map((i) => [i.id, i.name]));
  const skippedCampgroundNames = coverage.skippedCampgroundIds.map((id) => campgroundNames.get(id) ?? `#${id}`);
  const narrowsBroaderLevel =
    (coverage.level === "campground" && campgroundIds.length > 0 && recAreaIds.length > 0) ||
    (coverage.level === "campsite" && (recAreaIds.length > 0 || campgroundIds.length > 0));

  return (
    <div className="space-y-4">
      <Input label="Scan name (optional)" value={state.name}
        onChange={(e) => set("name", e.target.value)} placeholder="Yosemite summer trip" />
      <div data-tour="provider-select">
        <Select label="Provider" value={state.provider} onChange={(v) => set("provider", v)}
          options={PROVIDERS.map((p) => ({ value: p, label: p, disabled: p !== "RecreationDotGov" }))} />
      </div>
      <SearchSelect
        tourId="search-recreation-areas"
        label="Recreation Areas"
        selected={resolvedRecAreaIds}
        onChange={(items) => set("recAreaIds", items)}
        search={(q) => search.recreationAreas(q)}
        renderResult={(item) => <RecreationAreaResultRow item={item} />}
        placeholder="Search by name, e.g. Yosemite"
        idHint="Find this in the recreation.gov URL, e.g. https://www.recreation.gov/gateways/1076 → ID is 1076"
        suggestions={curatedRecAreas}
      />
      <AreaCoverageList
        areas={resolvedRecAreaIds}
        coverage={coverage}
        campgroundNames={campgroundNames}
        isLoading={areaCoverage.isLoading}
        isError={areaCoverage.isError}
      />
      <WizardMap
        selection={selection}
        byArea={areaCoverage.byArea}
        onPick={(items) => set("campgroundIds", items)}
      />
      <div data-tour="narrow-campground-campsite" className="space-y-4">
        <SearchSelect
          label="Campgrounds (optional)"
          selected={resolvedCampgroundIds}
          onChange={(items) => set("campgroundIds", items)}
          search={(q) => search.campgrounds(q, recAreaIds.length ? recAreaIds : null)}
          renderResult={(item) => <CampgroundResultRow item={item} />}
          placeholder="Search by name"
          hint={recAreaIds.length ? "Picking campgrounds narrows the scan to only those. This lists every campground in the areas above; typing doesn't filter it yet." : undefined}
          idHint="Find this in the recreation.gov URL, e.g. https://www.recreation.gov/camping/campgrounds/274314 → ID is 274314"
        />
        <SkippedCampgrounds names={skippedCampgroundNames} />
        <SearchSelect
          label="Campsites (optional)"
          selected={resolvedCampsiteIds}
          onChange={(items) => set("campsiteIds", items)}
          search={() => (campgroundIds.length ? search.campsites(campgroundIds) : Promise.resolve([]))}
          disabled={campgroundIds.length === 0}
          placeholder={campgroundIds.length ? "Search by site name" : "Select a campground first"}
          idHint="Find this in the recreation.gov URL, e.g. https://www.recreation.gov/camping/campsites/105081 → ID is 105081"
        />
        <CoverageTotal coverage={coverage} showRule={narrowsBroaderLevel} />
      </div>
    </div>
  );
}

function useResolveFallbackLabels(
  items: SelectedItem[],
  resolve: (ids: number[]) => Promise<SelectedItem[]>,
  apply: (items: SelectedItem[]) => void,
): SelectedItem[] {
  const fallbackIds = items.filter((i) => i.name === `ID ${i.id}`).map((i) => i.id);
  const { data } = useQuery({
    queryKey: ["resolve-ids", resolve.name, fallbackIds],
    queryFn: () => resolve(fallbackIds),
    enabled: fallbackIds.length > 0,
    staleTime: Infinity,
  });

  const resolved = data && data.length > 0
    ? items.map((i) => data.find((d) => d.id === i.id) ?? i)
    : items;

  useEffect(() => {
    if (!data || data.length === 0) return;
    if (resolved.some((u, idx) => u !== items[idx])) apply(resolved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  return resolved;
}

export function NotificationsFields({
  state,
  set,
  telegramAvailable,
  isAdmin = false,
  hasRecgovCredentials = false,
}: {
  state: ScanFormState;
  set: Setter;
  telegramAvailable: boolean;
  /** Auto-hold is admin-only while Recreation.gov sign-in is unreliable in production. */
  isAdmin?: boolean;
  hasRecgovCredentials?: boolean;
}) {
  const currentVal = String(state.pollingInterval);
  const pollingOptions = POLLING_OPTIONS.some((o) => o.value === currentVal)
    ? POLLING_OPTIONS
    : [{ value: currentVal, label: formatInterval(state.pollingInterval) }, ...POLLING_OPTIONS];

  return (
    <div className="space-y-4">
      <Select
        label="Polling interval"
        value={currentVal}
        onChange={(v) => set("pollingInterval", Number(v))}
        options={pollingOptions}
      />
      <Toggle label="Notify via email" checked={state.notifyEmail}
        onChange={(v) => set("notifyEmail", v)} />
      <Toggle
        label="Notify via Telegram"
        checked={state.notifyTelegram}
        disabled={!telegramAvailable}
        onChange={(v) => set("notifyTelegram", v)}
      />
      <Toggle label="Notify on new sites only" checked={state.notifyNewOnly}
        onChange={(v) => set("notifyNewOnly", v)} />
      {isAdmin && (
        <AutoHoldField
          checked={state.autoBook}
          onChange={(v) => set("autoBook", v)}
          hasRecgovCredentials={hasRecgovCredentials}
        />
      )}
    </div>
  );
}

function AutoHoldField({
  checked,
  onChange,
  hasRecgovCredentials,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  hasRecgovCredentials: boolean;
}) {
  const [infoOpen, setInfoOpen] = useState(false);
  const infoId = useId();

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Toggle
          label="Auto-hold in cart"
          checked={checked}
          disabled={!hasRecgovCredentials}
          onChange={onChange}
        />
        <button
          type="button"
          aria-label="What is auto-hold?"
          aria-expanded={infoOpen}
          aria-controls={infoId}
          onClick={() => setInfoOpen((o) => !o)}
          className={
            "flex h-5 w-5 items-center justify-center rounded-full border border-line-strong text-xs text-soft " +
            "hover:bg-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          }
        >
          i
        </button>
      </div>
      {infoOpen && (
        <p id={infoId} className="rounded-xl bg-muted-bg p-3 text-xs text-soft">
          When a matching site opens, CampBuddy signs in to your Recreation.gov account and adds it
          to your cart, which holds it for 15 minutes. You still check out and pay yourself. Your
          alert is sent either way. Uses the Recreation.gov login saved in Settings. Auto-hold
          applies to sites found from now on — sites this scan has already seen won't be added.
        </p>
      )}
      {!hasRecgovCredentials && (
        <p className="text-xs text-soft">
          Save your Recreation.gov login in{" "}
          <Link to="/settings" className="font-semibold text-good underline">
            Settings
          </Link>{" "}
          to use auto-hold.
        </p>
      )}
    </div>
  );
}
