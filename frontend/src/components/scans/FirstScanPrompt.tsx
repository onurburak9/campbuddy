import type { ReactNode } from "react";
import { Button } from "../ui/Button";
import firstCampUrl from "../../assets/sky/first-camp.svg";

/**
 * A small camp vignette, a line in the landing page's voice, and the one thing
 * to do: start a scan. Used on a first visit and when no scan is open.
 */
export function FirstScanPrompt({
  title,
  text,
  onNewScan,
  disabled = false,
  children,
}: {
  title: string;
  text: string;
  onNewScan: () => void;
  disabled?: boolean;
  /** Quieter extras under the button, e.g. "Take the tour". */
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 text-center">
      <img src={firstCampUrl} alt="" aria-hidden="true" width={300} height={120} className="h-auto w-[240px] select-none md:w-[300px]" />
      <h2 className="mb-1.5 mt-3.5 text-[28px] font-[780] leading-tight tracking-[-0.03em] text-ink md:text-[32px]">{title}</h2>
      <p className="mb-5 max-w-sm text-soft">{text}</p>
      <Button onClick={onNewScan} disabled={disabled} title={disabled ? "Scan limit reached" : undefined}>
        Start a scan
      </Button>
      <p className="mt-3 text-[12.5px] text-soft">{disabled ? "You've reached your scan limit." : "Takes about a minute."}</p>
      {children}
    </div>
  );
}
