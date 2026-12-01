import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

/**
 * One choice among a few, drawn as its own chip: outlined, filled when picked
 * (e.g. "Open now" / "All", or the wizard's quick picks). Put a set of them in
 * a role="group" with an aria-label.
 */
export function ChoiceChip({
  selected,
  className,
  ...rest
}: { selected: boolean } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-pressed">) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "inline-flex items-center rounded-full border-[1.5px] px-3.5 py-[7px] font-display text-[13.5px] font-semibold transition-colors",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        selected ? "border-on-bg bg-on-bg text-on-fg" : "border-line-strong text-ink hover:bg-raised",
        className,
      )}
      {...rest}
    />
  );
}
