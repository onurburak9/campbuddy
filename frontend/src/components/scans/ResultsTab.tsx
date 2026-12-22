import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAllScanResults, RESULTS_PAGE_SIZE } from "../../hooks/useResults";
import { hasGroupableResults } from "../../lib/groupResults";
import { ResultCard, ResultRows } from "./ResultCard";
import { GroupedResultsView } from "./GroupedResultsView";
import { Pagination } from "../ui/Pagination";
import { PageSizeSelect } from "../ui/PageSizeSelect";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import { Spinner } from "../ui/Spinner";
import { Segmented } from "../ui/Segmented";
import { ChoiceChip } from "../ui/ChoiceChip";
import { IllustratedEmpty } from "../ui/IllustratedEmpty";

type ViewMode = "grouped" | "flat";
type Show = "open" | "all";

/** Every opening, newest first, with the open ones up front. */
export function ResultsTab({ scanId, showCart = false }: { scanId: number; showCart?: boolean }) {
  const { data: all, isLoading } = useAllScanResults(scanId);
  const [search, setSearch] = useState("");
  const [facility, setFacility] = useState("all");
  const [type, setType] = useState("all");
  const [show, setShow] = useState<Show>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(RESULTS_PAGE_SIZE);
  const [view, setView] = useState<ViewMode>("grouped");
  const [viewInitialized, setViewInitialized] = useState(false);
  // One campground, when the map's "See open sites" opened this tab.
  const [params, setParams] = useSearchParams();
  const campgroundParam = params.get("campground");
  const campground = campgroundParam && all?.some((r) => r.facility_id === campgroundParam) ? campgroundParam : null;
  const campgroundName = all?.find((r) => r.facility_id === campground)?.facility_name;
  const clearCampground = () =>
    setParams((p) => { p.delete("campground"); return p; }, { replace: true });

  useEffect(() => {
    if (!viewInitialized && all) {
      setView(hasGroupableResults(all) ? "grouped" : "flat");
      // Start on what's open now, unless nothing is: then an empty list would look broken.
      setShow(all.some((r) => r.is_available) ? "open" : "all");
      setViewInitialized(true);
    }
  }, [all, viewInitialized]);

  const facilities = useMemo(
    () => Array.from(new Set((all ?? []).map((r) => r.facility_name))).sort(),
    [all],
  );
  const types = useMemo(
    () => Array.from(new Set((all ?? []).map((r) => r.campsite_type))).sort(),
    [all],
  );
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (all ?? []).filter(
      (r) =>
        (campground === null || r.facility_id === campground) &&
        (view === "flat" ? facility === "all" || r.facility_name === facility : true) &&
        (type === "all" || r.campsite_type === type) &&
        (show === "all" || r.is_available) &&
        (q === "" || `${r.site_name} ${r.facility_name}`.toLowerCase().includes(q)),
    );
  }, [all, search, facility, type, show, view, campground]);

  if (isLoading) return <div className="flex justify-center py-8"><Spinner /></div>;
  // Nothing found for this scan yet, ever. (Filters that empty the list keep their own line below.)
  if (!all || all.length === 0)
    return (
      <IllustratedEmpty scene="results" width={240} title="Nothing open yet.">
        We check every few minutes and tell you the moment a site opens.
      </IllustratedEmpty>
    );

  const resetPage = () => setPage(1);
  const pageItems = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <Segmented
          label="Group results"
          options={[{ value: "grouped", label: "Grouped" }, { value: "flat", label: "Flat" }]}
          value={view}
          onChange={setView}
        />
        {/* Full width on a phone, so the placeholder isn't cut off. */}
        <div className="w-full sm:w-56">
          <Input
            aria-label="Search results"
            placeholder="Search site or campground…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); resetPage(); }}
          />
        </div>
        {view === "flat" && (
          <Select
            value={facility}
            onChange={(v) => { setFacility(v); resetPage(); }}
            options={[{ value: "all", label: "All campgrounds" }, ...facilities.map((f) => ({ value: f, label: f }))]}
          />
        )}
        {campground && (
          <button
            type="button"
            aria-label="Show all campgrounds"
            onClick={() => { clearCampground(); resetPage(); }}
            className="inline-flex items-center gap-1.5 self-center rounded-full bg-good-bg px-3 py-1.5 text-sm font-semibold text-good"
          >
            {campgroundName} <span aria-hidden="true">×</span>
          </button>
        )}
        <Select
          value={type}
          onChange={(v) => { setType(v); resetPage(); }}
          options={[{ value: "all", label: "All types" }, ...types.map((t) => ({ value: t, label: t }))]}
        />
        <div role="group" aria-label="Show" className="ml-auto flex items-center gap-2 self-center">
          <ChoiceChip selected={show === "open"} onClick={() => { setShow("open"); resetPage(); }}>Open now</ChoiceChip>
          <ChoiceChip selected={show === "all"} onClick={() => { setShow("all"); resetPage(); }}>All</ChoiceChip>
        </div>
        {view === "flat" && (
          <PageSizeSelect value={pageSize} onChange={(n) => { setPageSize(n); resetPage(); }} />
        )}
      </div>
      {filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-soft">
          {show === "open" && !all.some((r) => r.is_available)
            ? "Nothing is open right now. We'll tell you when a site opens."
            : "No results match your filters"}
        </p>
      ) : view === "grouped" ? (
        <GroupedResultsView results={filtered} showCart={showCart} />
      ) : (
        <>
          <ResultRows>
            {pageItems.map((r) => <ResultCard key={r.id} result={r} showCart={showCart} />)}
          </ResultRows>
          <Pagination
            page={page}
            hasNext={page * pageSize < filtered.length}
            onPrev={() => setPage((p) => Math.max(1, p - 1))}
            onNext={() => setPage((p) => p + 1)}
          />
        </>
      )}
    </div>
  );
}
