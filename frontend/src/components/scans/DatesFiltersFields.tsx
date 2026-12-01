import { useMemo, useState } from "react";
import { Input } from "../ui/Input";
import { Select } from "../ui/Select";
import { Toggle } from "../ui/Toggle";
import { Button } from "../ui/Button";
import { ChoiceChip } from "../ui/ChoiceChip";
import { WindowRangePicker } from "./WindowRangePicker";
import type { ScanFormState, Setter } from "./useScanFormState";
import type { EquipmentType, SearchWindow } from "../../types";
import { EQUIPMENT_TYPE_OPTIONS } from "../../lib/equipmentTypes";
import {
  anyWeekendNightInMonth,
  nextTwoWeekends,
  nextWeekend,
  upcomingMonths,
  weekendsInMonth,
  wholeMonth,
} from "../../lib/dateTemplates";
import type { DateTemplateResult } from "../../lib/dateTemplates";
import { describeSearch, DAY_NAMES } from "../../lib/describeSearch";

const DAYS = DAY_NAMES.map((label, i) => ({ i, label }));

export function windowNights(w: SearchWindow): number | null {
  if (!w.start_date || !w.end_date) return null;
  const diffDays = Math.round(
    (new Date(w.end_date).getTime() - new Date(w.start_date).getTime()) / 86_400_000,
  );
  return diffDays > 0 ? diffDays : null;
}

/** The template a quick pick produced, if the dates still match it exactly. */
function matches(result: DateTemplateResult, state: ScanFormState): boolean {
  const days = (d: number[]) => [...d].sort().join(",");
  return (
    result.nights === state.nights &&
    result.weekendsOnly === state.weekendsOnly &&
    days(result.daysOfWeek) === days(state.daysOfWeek) &&
    result.windows.length === state.windows.length &&
    result.windows.every(
      (w, i) => w.start_date === state.windows[i].start_date && w.end_date === state.windows[i].end_date,
    )
  );
}

function DateTemplateRow({ state, set }: { state: ScanFormState; set: Setter }) {
  const now = useMemo(() => new Date(), []);
  const months = useMemo(() => upcomingMonths(now), [now]);
  const [monthKey, setMonthKey] = useState(months[0].key);
  const month = months.find((m) => m.key === monthKey) ?? months[0];

  // Templates replace the whole date config rather than merging, so a leftover
  // filter from a previous pick can't silently narrow the generated window.
  const apply = (result: DateTemplateResult) => {
    set("windows", result.windows);
    set("nights", result.nights);
    set("weekendsOnly", result.weekendsOnly);
    set("daysOfWeek", result.daysOfWeek);
  };
  const chip = (label: string, result: DateTemplateResult) => (
    <ChoiceChip key={label} selected={matches(result, state)} onClick={() => apply(result)}>
      {label}
    </ChoiceChip>
  );

  return (
    <div data-tour="quick-picks" className="space-y-2.5">
      <span className="block text-[13px] font-[650] text-ink">Quick picks</span>
      <div className="flex flex-wrap gap-2">
        {chip("Next weekend", nextWeekend(now))}
        {chip("Next 2 weekends", nextTwoWeekends(now))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Select label="Month" className="w-auto" value={monthKey} onChange={setMonthKey}
          options={months.map((m) => ({ value: m.key, label: m.label }))} />
        {chip(`All of ${month.name}`, wholeMonth(monthKey, now))}
        {chip(`Weekends in ${month.name}`, weekendsInMonth(monthKey, now))}
        {chip(`Any Fri/Sat night in ${month.name}`, anyWeekendNightInMonth(monthKey, now))}
      </div>
    </div>
  );
}

export function DatesFiltersFields({ state, set }: { state: ScanFormState; set: Setter }) {
  const updateWindow = (idx: number, patch: Partial<SearchWindow>) =>
    set("windows", state.windows.map((w, i) => (i === idx ? { ...w, ...patch } : w)));
  const addWindow = () => set("windows", [...state.windows, { start_date: "", end_date: "" }]);
  const removeWindow = (idx: number) => set("windows", state.windows.filter((_, i) => i !== idx));
  const toggleDay = (d: number) =>
    set(
      "daysOfWeek",
      state.daysOfWeek.includes(d)
        ? state.daysOfWeek.filter((x) => x !== d)
        : [...state.daysOfWeek, d],
    );
  const toggleEquipmentType = (t: EquipmentType) =>
    set(
      "equipmentTypes",
      state.equipmentTypes.includes(t)
        ? state.equipmentTypes.filter((x) => x !== t)
        : [...state.equipmentTypes, t],
    );

  const windowNightCounts = state.windows
    .map((w) => windowNights(w))
    .filter((n): n is number => n !== null);
  const shortestWindowNights = windowNightCounts.length ? Math.min(...windowNightCounts) : null;
  const nightsExceedWindow = shortestWindowNights !== null && state.nights > shortestWindowNights;
  // Mirrors the payload's Math.max(1, nights) so the summary never reads
  // "0 nights" while the nights field is momentarily cleared.
  const summary = describeSearch(
    state.windows,
    Math.max(1, state.nights),
    state.weekendsOnly,
    state.daysOfWeek,
  );

  return (
    <div className="space-y-5">
      <DateTemplateRow state={state} set={set} />
      <div className="space-y-2">
        <span className="block text-[13px] font-[650] text-ink">Search windows</span>
        {state.windows.map((w, i) => (
          <WindowRangePicker
            key={i}
            window={w}
            index={i}
            isFirst={i === 0}
            nights={windowNights(w)}
            onChange={(patch) => updateWindow(i, patch)}
            onRemove={() => removeWindow(i)}
          />
        ))}
        <Button type="button" variant="chip" size="sm" onClick={addWindow}>
          + Add window
        </Button>
      </div>
      <div className="grid gap-x-3.5 gap-y-5 sm:grid-cols-2">
        <div data-tour="nights-field">
          <Input
            label="Consecutive nights"
            hint="How long a stay to look for, exactly: 2 won't match a single free night. Quick picks overwrite this."
            type="number"
            min={1}
            value={state.nights === 0 ? "" : state.nights}
            onChange={(e) => {
              const raw = e.target.value;
              if (raw === "") { set("nights", 0); return; }
              const parsed = Number(raw);
              if (Number.isNaN(parsed)) return;
              set("nights", Math.max(1, parsed));
            }}
            onBlur={() => { if (state.nights === 0) set("nights", 1); }}
          />
        </div>
        <div>
          <span className="mb-1.5 block text-[13px] font-[650] text-ink">Gear</span>
          <div role="group" aria-label="Gear" className="flex flex-wrap gap-1.5">
            {EQUIPMENT_TYPE_OPTIONS.map((opt) => (
              <ChoiceChip
                key={opt.value}
                selected={state.equipmentTypes.includes(opt.value)}
                onClick={() => toggleEquipmentType(opt.value)}
              >
                {opt.label}
              </ChoiceChip>
            ))}
          </div>
          <p className="mt-1.5 text-[12.5px] text-soft">Pick none to match any gear.</p>
        </div>
      </div>
      {nightsExceedWindow && (
        <p className="text-sm text-warn">
          Consecutive nights ({state.nights}) can't be longer than the shortest search window ({shortestWindowNights} night{shortestWindowNights === 1 ? "" : "s"}).
        </p>
      )}
      <div>
        <span className="mb-1.5 block text-[13px] font-[650] text-ink">Days of week</span>
        <div role="group" aria-label="Days of week" className="flex flex-wrap gap-1.5">
          {DAYS.map((d) => (
            <ChoiceChip key={d.i} selected={state.daysOfWeek.includes(d.i)} onClick={() => toggleDay(d.i)}>
              {d.label}
            </ChoiceChip>
          ))}
        </div>
      </div>
      <Toggle label="Weekends only" checked={state.weekendsOnly}
        onChange={(v) => set("weekendsOnly", v)} />
      <div className="rounded-2xl border border-line bg-surface px-4 py-3.5">
        <p className="font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-soft">what we'll search</p>
        <p
          data-testid="search-summary"
          data-tour="search-summary"
          className={summary ? "mt-1.5 text-sm text-ink" : "mt-1.5 text-sm text-soft"}
        >
          {summary ?? "Pick a quick pick above, or add a window, to see what you'll be searching."}
        </p>
      </div>
    </div>
  );
}
