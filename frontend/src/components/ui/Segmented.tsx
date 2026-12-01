import type { ComponentType } from "react";
import { cn } from "../../lib/cn";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ComponentType<{ className?: string }>;
}

interface Props<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name for the group, e.g. "Day or night". */
  label: string;
  /** On phones, show only the icons (the labels stay for screen readers). */
  iconsOnPhone?: boolean;
  className?: string;
}

/**
 * Pick one of a few choices, as a frosted pill with the chosen one filled in
 * (e.g. Match my device / Day / Night). Each choice is a toggle button with
 * aria-pressed, inside a named group.
 */
export function Segmented<T extends string>({ options, value, onChange, label, iconsOnPhone = false, className }: Props<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "inline-flex rounded-full border-[1.5px] border-chipline bg-chip p-1 backdrop-blur-[6px] transition-colors duration-[900ms]",
        className
      )}
    >
      {options.map(({ value: v, label: text, icon: Icon }) => {
        const active = v === value;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(v)}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-2.5 py-1.5 font-display text-[13px] font-semibold transition-colors duration-300 md:px-3.5",
              "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              active ? "bg-on-bg text-on-fg" : "text-ink"
            )}
          >
            {Icon && <Icon className="h-[15px] w-[15px]" />}
            <span className={cn(Icon && iconsOnPhone && "sr-only md:not-sr-only")}>{text}</span>
          </button>
        );
      })}
    </div>
  );
}
