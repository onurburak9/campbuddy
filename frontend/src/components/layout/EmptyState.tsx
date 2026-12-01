import { FirstScanPrompt } from "../scans/FirstScanPrompt";

/**
 * The scan list with no scans. On phones the list is the whole page, so it
 * gets the first-visit invitation; beside the page on larger screens, which
 * shows that invitation already, it's just a quiet line.
 */
export function EmptyState({ onNewScan, disabled }: { onNewScan: () => void; disabled?: boolean }) {
  return (
    <>
      <div className="flex flex-1 items-center justify-center py-8 md:hidden">
        <FirstScanPrompt
          title="Pick your first campground."
          text="We'll keep watch and tell you the moment a site opens."
          onNewScan={onNewScan}
          disabled={disabled}
        />
      </div>
      <p className="hidden px-1 py-2 text-[13px] leading-snug text-soft md:block">
        No scans yet. Your first one will show up here.
      </p>
    </>
  );
}
