import { useRef, type KeyboardEvent } from "react";
import { cn } from "../../lib/cn";

interface Props {
  tabs: { id: string; label: string }[];
  active: string;
  onChange: (id: string) => void;
  /** Accessible name for the tab list, e.g. "Scan sections". */
  label?: string;
}

/**
 * A pill segment of tabs. Only the active tab is in the Tab order; the arrow
 * keys, Home and End move between tabs and select them (WAI-ARIA tabs pattern).
 */
export function Tabs({ tabs, active, onChange, label }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = tabs.length - 1;
    const next =
      e.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : e.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : null;
    if (next === null) return;
    e.preventDefault();
    onChange(tabs[next].id);
    refs.current[next]?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-muted-bg p-1"
    >
      {tabs.map((t, i) => {
        const selected = active === t.id;
        return (
          <button
            key={t.id}
            ref={(el) => (refs.current[i] = el)}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-full px-4 py-[7px] font-display text-sm font-[650] transition-colors",
              "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              selected ? "bg-surface text-ink shadow-sm" : "text-soft hover:text-ink"
            )}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
