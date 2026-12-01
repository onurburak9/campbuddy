import { useEffect, useState } from "react";
import { useScanFormState } from "../scans/useScanFormState";
import { ProviderSitesFields, NotificationsFields } from "../scans/ScanForm";
import { DatesFiltersFields, windowNights } from "../scans/DatesFiltersFields";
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

const STEPS = ["Provider & Sites", "Dates & Filters", "Notifications"];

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
        "flex h-5 w-5 items-center justify-center rounded-full border border-sand-200 text-xs text-stone-500 " +
        "hover:bg-sand-100 dark:border-[#222] dark:text-[#888] dark:hover:bg-[#222] " +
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
    setStep((s) => Math.min(2, s + 1));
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

  return (
    <section className="flex flex-1 overflow-hidden">
      <div className="hidden w-56 border-r border-sand-200 p-6 dark:border-[#222] md:block">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-stone-800 dark:text-[#EEE]">New Scan</h2>
          {stepTour && <TourHelpButton onClick={stepTour.start} />}
        </div>
        <VerticalStepIndicator steps={STEPS} current={step} />
      </div>
      <div className="flex flex-1 flex-col overflow-y-auto p-4 md:p-6">
        <div className="mb-4 flex items-center justify-between md:hidden">
          <p className="text-sm font-medium text-stone-600 dark:text-[#AAA]">
            Step {step + 1} of {STEPS.length} · {STEPS[step]}
          </p>
          {stepTour && <TourHelpButton onClick={stepTour.start} />}
        </div>
        <div className="max-w-xl flex-1">
          {step === 0 && <ProviderSitesFields state={form.state} set={form.set} />}
          {step === 1 && <DatesFiltersFields state={form.state} set={form.set} />}
          {step === 2 && (
            <NotificationsFields
              state={form.state}
              set={form.set}
              telegramAvailable={!!user?.has_telegram}
              isAdmin={!!user?.is_admin}
              hasRecgovCredentials={!!user?.has_recgov_credentials}
            />
          )}
          {step === 2 && atLimit && (
            <p className="mt-4 text-sm text-[#DC2626]">
              You've reached your scan limit ({user?.scans_used} / {user?.scan_limit}). Delete an existing scan to create a new one.
            </p>
          )}
          {error && <p className="mt-4 text-sm text-[#DC2626]">{error}</p>}
        </div>
        <div className="mt-6 flex justify-between border-t border-sand-200 pt-4 dark:border-[#222]">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <div className="flex gap-2">
            {step > 0 && <Button variant="secondary" onClick={() => setStep((s) => s - 1)}>Back</Button>}
            {step < 2
              ? <Button onClick={next}>Next →</Button>
              : <Button onClick={onCreate} disabled={create.isPending || atLimit} title={atLimit ? "Scan limit reached" : undefined}>
                  {create.isPending ? "Creating…" : "Create Scan"}
                </Button>}
          </div>
        </div>
      </div>
    </section>
  );
}
