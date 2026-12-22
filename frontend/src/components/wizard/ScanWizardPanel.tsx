import { useEffect, useState } from "react";
import { useScanFormState } from "../scans/useScanFormState";
import { ProviderSitesFields, NotificationsFields } from "../scans/ScanForm";
import { DatesFiltersFields, windowNights } from "../scans/DatesFiltersFields";
import { SitePreferencesFields } from "../scans/SitePreferencesFields";
import { VerticalStepIndicator } from "./VerticalStepIndicator";
import { Button } from "../ui/Button";
import { useCreateScan } from "../../hooks/useScans";
import { useAuth } from "../../contexts/AuthContext";
import {
  hasSeenWizardTour,
  startWizardProviderTour,
  hasSeenWizardDatesTour,
  startWizardDatesTour,
} from "../../lib/tour";
import { windowsBlockingReason } from "../../lib/searchWindows";

/** One question per step: a short name for the trail, a title and one line of help. */
const STEPS = [
  {
    name: "Campground",
    title: "Where do you want to camp?",
    help: "Pick a recreation area, then narrow it to campgrounds or sites if you have favorites.",
  },
  {
    name: "Dates and gear",
    title: "When do you want to go?",
    help: "Pick exact dates or a flexible window. We'll check every night inside it.",
  },
  {
    name: "The site",
    title: "What matters at the site?",
    help: "Optional. You'll hear about every open site either way. Pick what you'd like and we'll list the best fits first.",
  },
  {
    name: "How we tell you",
    title: "How should we tell you?",
    help: "We'll send an alert the moment a site opens. You book it yourself.",
  },
];
const LAST = STEPS.length - 1;

const STEP_TOURS: (undefined | { start: () => () => void; hasSeen: () => boolean })[] = [
  { start: startWizardProviderTour, hasSeen: hasSeenWizardTour },
  { start: startWizardDatesTour, hasSeen: hasSeenWizardDatesTour },
];

function TourHelpButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-label="Show tips for this step"
      onClick={onClick}
      className={
        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line-strong text-xs font-bold text-soft " +
        "transition-colors hover:bg-raised hover:text-ink " +
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus " +
        (className ?? "")
      }
    >
      ?
    </button>
  );
}

export function ScanWizardPanel({ onClose, onCreated }: {
  onClose: () => void; onCreated: (id: number) => void;
}) {
  const form = useScanFormState();
  const create = useCreateScan();
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const atLimit = !!user && user.scans_used >= user.scan_limit;

  // Each step owns its tour and its own seen flag, so reaching the dates step
  // for the first time still gets an introduction even on a later visit.
  const stepTour = STEP_TOURS[step];

  useEffect(() => {
    if (!stepTour || stepTour.hasSeen()) return;
    return stepTour.start();
  }, [stepTour]);

  const hasAnyIds = form.state.recAreaIds.length > 0 || form.state.campgroundIds.length > 0 || form.state.campsiteIds.length > 0;
  const windowsReason = windowsBlockingReason(form.state.windows, new Date());
  const windowNightCounts = form.state.windows.map(windowNights).filter((n): n is number => n !== null);
  const shortestWindowNights = windowNightCounts.length ? Math.min(...windowNightCounts) : null;
  const nightsExceedWindow = shortestWindowNights !== null && form.state.nights > shortestWindowNights;

  function next() {
    setError(null);
    if (step === 0 && !hasAnyIds) { setError("Enter at least one Recreation Area, Campground, or Campsite ID."); return; }
    if (step === 1 && windowsReason) { setError(windowsReason); return; }
    if (step === 1 && nightsExceedWindow) { setError(`Consecutive nights can't be longer than the shortest search window (${shortestWindowNights} nights).`); return; }
    setStep((s) => Math.min(LAST, s + 1));
  }

  async function onCreate() {
    setError(null);
    if (windowsReason) { setError(windowsReason); return; }
    if (nightsExceedWindow) { setError(`Consecutive nights can't be longer than the shortest search window (${shortestWindowNights} nights).`); return; }
    try {
      const scan = await create.mutateAsync(form.toScanCreatePayload());
      onCreated(scan.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create scan");
    }
  }

  const current = STEPS[step];

  return (
    <section className="flex flex-1 overflow-hidden">
      <aside className="hidden w-[260px] shrink-0 border-r border-line bg-surface px-6 py-7 md:block">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-soft">new scan</p>
            <h2 className="mt-1.5 text-[22px] font-bold tracking-[-0.02em] text-ink">Where and when</h2>
          </div>
          {stepTour && <TourHelpButton onClick={stepTour.start} />}
        </div>
        <div className="mt-[22px]">
          <VerticalStepIndicator steps={STEPS.map((s) => s.name)} current={step} />
        </div>
      </aside>
      <div className="flex flex-1 flex-col overflow-y-auto px-4 py-6 md:px-[34px] md:py-7">
        <div className="flex items-start justify-between gap-3">
          <p className="font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-soft">
            <span className="hidden md:inline">step {step + 1} of {STEPS.length}</span>
            {/* Phones have no trail, so name the step here. */}
            <span className="md:hidden">step {step + 1} of {STEPS.length} · {current.name}</span>
          </p>
          {stepTour && <TourHelpButton className="md:hidden" onClick={stepTour.start} />}
        </div>
        <h1 className="mb-1 mt-1.5 text-[30px] font-[780] leading-tight tracking-[-0.03em] text-ink">{current.title}</h1>
        <p className="mb-5 max-w-xl leading-normal text-soft">{current.help}</p>
        <div className="max-w-xl flex-1">
          {step === 0 && <ProviderSitesFields state={form.state} set={form.set} />}
          {step === 1 && <DatesFiltersFields state={form.state} set={form.set} />}
          {step === 2 && (
            <SitePreferencesFields value={form.state.sitePreferences} onChange={(v) => form.set("sitePreferences", v)} />
          )}
          {step === LAST && (
            <NotificationsFields
              state={form.state}
              set={form.set}
              telegramAvailable={!!user?.has_telegram}
              isAdmin={!!user?.is_admin}
              hasRecgovCredentials={!!user?.has_recgov_credentials}
            />
          )}
          {step === LAST && atLimit && (
            <p className="mt-4 text-sm text-warn">
              You've reached your scan limit ({user?.scans_used} / {user?.scan_limit}). Delete an existing scan to create a new one.
            </p>
          )}
          {error && <p role="alert" className="mt-4 text-sm text-warn">{error}</p>}
        </div>
        <div className="mt-[26px] flex max-w-xl flex-wrap items-center gap-2.5">
          {step > 0 && <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>Back</Button>}
          {step < LAST
            ? <Button onClick={next}>Next: {STEPS[step + 1].name.toLowerCase()}</Button>
            : <Button onClick={onCreate} disabled={create.isPending || atLimit} title={atLimit ? "Scan limit reached" : undefined}>
                {create.isPending ? "Creating…" : "Create scan"}
              </Button>}
          <Button variant="ghost" className="ml-auto" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </section>
  );
}
