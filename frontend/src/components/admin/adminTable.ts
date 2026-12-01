// Calm admin tables: hairlines between rows, mono column headers and numbers.

export const TABLE = "w-full min-w-[560px] border-collapse text-left text-sm";
export const TH = "whitespace-nowrap border-b border-line px-4 py-3 font-code text-[11px] font-semibold uppercase tracking-[0.07em] text-soft";
export const TD = "border-t border-line px-4 py-[13px] text-ink";
export const MONO = "font-code text-[13px]";

/** "Jun 30", or "Jun 30, 2025" for another year. */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

/**
 * The panel a table sits in. It scrolls sideways on a phone, never the page;
 * `relative` keeps the tables' sr-only header labels (absolutely placed) inside it.
 */
export const TABLE_PANEL = "relative overflow-x-auto rounded-[18px] border border-line bg-surface";
