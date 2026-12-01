import { useId, type InputHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

/** Shared by Input and Select so every field looks the same. */
export const fieldClasses = cn(
  "w-full rounded-xl border-[1.5px] border-line-strong bg-raised px-3.5 py-[11px] font-display text-[15px] text-ink",
  "placeholder:text-soft outline-none transition-colors",
  "focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-focus",
  "disabled:cursor-not-allowed disabled:opacity-50"
);

export const labelClasses = "mb-1.5 flex items-center gap-1 font-display text-[13px] font-[650] text-ink";

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({ label, error, hint, className, id, ...rest }: Props) {
  const errorId = useId();
  return (
    <div>
      <label className="block">
        {label && (
          <span className={labelClasses}>
            {label}
            {hint && (
              <span
                // Decorative: keeps the "i" out of the field's accessible name.
                aria-hidden
                title={hint}
                className="inline-flex h-3.5 w-3.5 shrink-0 cursor-help items-center justify-center rounded-full border border-line-strong text-[10px] leading-none text-soft"
              >
                i
              </span>
            )}
          </span>
        )}
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(fieldClasses, error && "border-warn", className)}
          {...rest}
        />
      </label>
      {error && (
        <p id={errorId} className="mt-1.5 text-[13px] text-warn">
          {error}
        </p>
      )}
    </div>
  );
}
