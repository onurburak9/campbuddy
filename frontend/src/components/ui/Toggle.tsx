import { cn } from "../../lib/cn";

interface Props {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
}

/** An on/off switch. On is good green; off is an outlined track. */
export function Toggle({ checked, onChange, label, disabled }: Props) {
  return (
    <label className={cn("flex items-center gap-3", disabled ? "opacity-50" : "cursor-pointer")}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-[22px] w-[38px] shrink-0 rounded-full border-[1.5px] transition-colors disabled:cursor-not-allowed",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
          checked ? "border-good bg-good" : "border-control bg-line-strong"
        )}
      >
        <span
          aria-hidden
          className={cn(
            "absolute left-[1.5px] top-[1.5px] h-4 w-4 rounded-full bg-on-accent shadow-sm transition-transform",
            checked ? "translate-x-4" : "translate-x-0"
          )}
        />
      </button>
      {label && <span className="text-sm text-ink">{label}</span>}
    </label>
  );
}
