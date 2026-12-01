function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[18px] border border-line bg-surface px-[18px] py-4">
      <p className="text-[30px] font-[780] leading-tight tracking-[-0.03em] text-ink">{value}</p>
      <p className="mt-0.5 font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-soft">{label}</p>
    </div>
  );
}

/** The scan's numbers at a glance. "In cart" only shows for admins with auto-hold. */
export function StatsRow({ checks, sitesFound, checksOk, openNow, inCart }: {
  checks: number; sitesFound: number; checksOk: number; openNow: number; inCart?: number;
}) {
  return (
    <div className={inCart != null ? "grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5" : "grid grid-cols-2 gap-3 md:grid-cols-4"}>
      <Stat label="Checks" value={String(checks)} />
      <Stat label="Sites found" value={String(sitesFound)} />
      <Stat label="Checks ok" value={`${checksOk}%`} />
      <Stat label="Open now" value={String(openNow)} />
      {inCart != null && <Stat label="In cart" value={String(inCart)} />}
    </div>
  );
}
