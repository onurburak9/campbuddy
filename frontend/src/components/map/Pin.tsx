import { cn } from "../../lib/cn";
import type { PinTone } from "../../lib/groupPins";

const TONES: Record<PinTone, string> = {
  watched: "border-on-accent bg-pin text-on-accent",
  available: "border-pin bg-on-accent text-pin",
  unmonitored: "border-on-accent bg-pin-off text-on-accent",
  open: "border-on-accent bg-accent text-on-accent",
};

/** The dot itself, also used in the key under the map. */
export function PinDot({ tone, text = "", selected = false }: { tone: PinTone; text?: string; selected?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid place-items-center rounded-full border-[2.5px] font-bold leading-none shadow-md",
        text ? "h-[26px] min-w-[26px] px-1.5 text-[13px]" : tone === "unmonitored" ? "h-3 w-3" : "h-[18px] w-[18px]",
        TONES[tone],
        // Ink, not orange: on the scan page orange means a site is open.
        selected && "outline outline-[3px] outline-offset-1 outline-ink",
      )}
    >
      {text}
    </span>
  );
}

export function Pin({ tone, text, label, selected, onClick }: {
  tone: PinTone; text: string; label: string; selected: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      title={label}
      onClick={onClick}
      className={
        "grid h-8 min-w-8 place-items-center rounded-full " +
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      }
    >
      <PinDot tone={tone} text={text} selected={selected} />
    </button>
  );
}
