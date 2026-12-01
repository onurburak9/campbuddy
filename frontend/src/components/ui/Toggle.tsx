import { useId, type ReactNode } from "react";
import { cn } from "../../lib/cn";

interface Props {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  /** A short line under a bold label, e.g. where an alert goes. Not part of the switch's name. */
  description?: ReactNode;
  disabled?: boolean;
}

/** An on/off switch. On is good green; off is a quiet track. */
export function Toggle({ checked, onChange, label, description, disabled }: Props) {
  const descId = useId();
  const row = (
    <label className={cn("flex items-center gap-3", disabled ? "opacity-50" : "cursor-pointer")}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? descId : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors disabled:cursor-not-allowed",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
          checked ? "bg-good" : "bg-line-strong"
        )}
      >
        <span
          aria-hidden
          className={cn(
            "absolute left-[3px] top-[3px] h-4 w-4 rounded-full bg-on-accent transition-transform",
            checked ? "translate-x-4" : "translate-x-0"
          )}
        />
      </button>
      {label && <span className={cn("text-ink", description ? "text-[15px] font-bold" : "text-sm")}>{label}</span>}
    </label>
  );
  if (!description) return row;
  return (
    <div>
      {row}
      <p id={descId} className="ml-[50px] text-[12.5px] leading-snug text-soft">
        {description}
      </p>
    </div>
  );
}
