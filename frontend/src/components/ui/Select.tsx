import { cn } from "../../lib/cn";
import { fieldClasses, labelClasses } from "./Input";

interface Props {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; disabled?: boolean }[];
  label?: string;
  className?: string;
}

export function Select({ value, onChange, options, label, className }: Props) {
  return (
    <label className="block">
      {label && <span className={labelClasses}>{label}</span>}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cn(fieldClasses, "pr-9", className)}>
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
