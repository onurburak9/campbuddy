import { cn } from "../../lib/cn";
import { fieldClasses, labelClasses } from "./Input";
import { ChevronDownIcon } from "./icons";

interface Props {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; disabled?: boolean }[];
  label?: string;
  /** Sizes the field (e.g. "w-32", "w-auto"). */
  className?: string;
}

/**
 * A dropdown that looks like the other fields. The browser's own arrow sits
 * flush against the edge and differs by browser, so it's hidden and replaced
 * with our stroked chevron, inset like the field's text.
 */
export function Select({ value, onChange, options, label, className }: Props) {
  return (
    <label className="block">
      {label && <span className={labelClasses}>{label}</span>}
      <span className={cn("relative block", className)}>
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn(fieldClasses, "cursor-pointer appearance-none pr-10")}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-soft" />
      </span>
    </label>
  );
}
