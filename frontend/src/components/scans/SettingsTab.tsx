import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useScanFormState } from "./useScanFormState";
import { ProviderSitesFields, NotificationsFields } from "./ScanForm";
import { DatesFiltersFields, windowNights } from "./DatesFiltersFields";
import { SitePreferencesFields } from "./SitePreferencesFields";
import { useScanPlaces } from "./scanPlaces";
import { Button } from "../ui/Button";
import { Toggle } from "../ui/Toggle";
import { useUpdateScan } from "../../hooks/useScans";
import { useAuth } from "../../contexts/AuthContext";
import { describeSearch } from "../../lib/describeSearch";
import { EQUIPMENT_TYPE_LABELS } from "../../lib/equipmentTypes";
import { describeSitePreferences } from "../../lib/sitePreferences";
import { formatInterval, maskEmail } from "../../lib/format";
import type { Scan, ScanUpdatePayload } from "../../types";

function Panel({ children }: { children: ReactNode }) {
  return <section className="rounded-[18px] border border-line bg-surface px-[22px] py-5">{children}</section>;
}

/**
 * What the scan watches, as a readable summary with Edit, and how it tells you,
 * as switches that save right away. Edit opens the full form, mounted fresh so
 * it starts from the scan as it is now; the switches hide while it's open, so
 * the form can't send back a value they just changed.
 */
export function SettingsTab({ scan, editing = false, onEditingChange }: {
  scan: Scan;
  editing?: boolean;
  onEditingChange?: (editing: boolean) => void;
}) {
  const [saved, setSaved] = useState(false);
  const alerts = useUpdateScan();
  const setEditing = (next: boolean) => {
    if (next) setSaved(false);
    onEditingChange?.(next);
  };
  if (editing) {
    return (
      <EditScan
        scan={scan}
        onDone={(didSave) => {
          setSaved(didSave);
          setEditing(false);
        }}
      />
    );
  }
  return (
    <div className="max-w-3xl space-y-3">
      {/* Edit waits for a switch that's still saving, so the form starts from its new value. */}
      <WhatWeWatch scan={scan} onEdit={() => setEditing(true)} saved={saved} editDisabled={alerts.isPending} />
      <HowWeTellYou scan={scan} update={alerts} />
    </div>
  );
}

function WhatWeWatch({ scan, onEdit, saved, editDisabled }: {
  scan: Scan; onEdit: () => void; saved: boolean; editDisabled: boolean;
}) {
  const places = useScanPlaces(scan);
  const when = describeSearch(scan.search_windows, scan.nights, scan.weekends_only, scan.days_of_week ?? []);
  const gear = scan.equipment_types?.length
    ? scan.equipment_types.map((t) => EQUIPMENT_TYPE_LABELS[t]).join(", ")
    : "Any";
  return (
    <Panel>
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-bold text-ink">What we watch</h2>
        <div className="flex items-center gap-3">
          {saved && <span role="status" className="text-sm text-good">Saved</span>}
          <Button variant="chip" size="sm" onClick={onEdit} disabled={editDisabled}>Edit</Button>
        </div>
      </div>
      <dl className="grid grid-cols-1 gap-x-[18px] gap-y-1 text-sm sm:grid-cols-[160px_1fr] sm:gap-y-2.5">
        <dt className="text-soft">Where</dt>
        <dd className="mb-2 font-semibold text-ink sm:mb-0">{places.join(" · ") || "—"}</dd>
        <dt className="text-soft">When</dt>
        <dd className="mb-2 font-semibold text-ink sm:mb-0">{when || "—"}</dd>
        <dt className="text-soft">Gear</dt>
        <dd className="mb-2 font-semibold text-ink sm:mb-0">{gear}</dd>
        <dt className="text-soft">Site</dt>
        <dd className="mb-2 font-semibold text-ink sm:mb-0">{describeSitePreferences(scan.site_preferences)}</dd>
        <dt className="text-soft">Check every</dt>
        <dd className="font-code font-semibold text-ink">{formatInterval(scan.polling_interval)}</dd>
      </dl>
    </Panel>
  );
}

type Alert = "notify_via_email" | "notify_via_telegram" | "notify_on_new_only";

function HowWeTellYou({ scan, update }: { scan: Scan; update: ReturnType<typeof useUpdateScan> }) {
  const { user } = useAuth();
  // Shown right away, saved in the background; put back if the save fails.
  const [values, setValues] = useState(() => pick(scan));
  const [failed, setFailed] = useState(false);
  useEffect(() => setValues(pick(scan)), [scan]);

  async function change(field: Alert, next: boolean) {
    const before = values;
    setValues({ ...values, [field]: next });
    setFailed(false);
    try {
      await update.mutateAsync({ id: scan.id, payload: { [field]: next } as ScanUpdatePayload });
    } catch {
      setValues(before);
      setFailed(true);
    }
  }

  const telegram = !!user?.has_telegram;
  return (
    <Panel>
      <h2 className="text-[17px] font-bold text-ink">How we tell you</h2>
      <div className="mt-3.5 space-y-3">
        <Toggle
          label="Email"
          description={user?.email ? maskEmail(user.email) : "To the address on your account"}
          checked={values.notify_via_email}
          onChange={(v) => change("notify_via_email", v)}
        />
        <Toggle
          label="Telegram"
          description={
            telegram ? "To your Telegram chat" : (
              <>
                Connect it in <Link to="/settings" className="font-semibold text-good underline">account settings</Link>
              </>
            )
          }
          disabled={!telegram}
          checked={values.notify_via_telegram}
          onChange={(v) => change("notify_via_telegram", v)}
        />
        <Toggle
          label="Only new openings"
          description="A site that disappears and comes back counts as new"
          checked={values.notify_on_new_only}
          onChange={(v) => change("notify_on_new_only", v)}
        />
      </div>
      {failed && <p role="alert" className="mt-3 text-sm text-warn">Couldn't save that change. Try again.</p>}
    </Panel>
  );
}

function pick(scan: Scan): Record<Alert, boolean> {
  return {
    notify_via_email: scan.notify_via_email,
    notify_via_telegram: scan.notify_via_telegram,
    notify_on_new_only: scan.notify_on_new_only,
  };
}

function EditScan({ scan, onDone }: { scan: Scan; onDone: (saved: boolean) => void }) {
  const form = useScanFormState(scan);
  const update = useUpdateScan();
  const { user } = useAuth();
  const [error, setError] = useState<string | null>(null);

  const windowNightCounts = form.state.windows.map(windowNights).filter((n): n is number => n !== null);
  const shortestWindowNights = windowNightCounts.length ? Math.min(...windowNightCounts) : null;
  const nightsExceedWindow = shortestWindowNights !== null && form.state.nights > shortestWindowNights;

  async function onSave() {
    setError(null);
    if (nightsExceedWindow) { setError(`Consecutive nights can't be longer than the shortest search window (${shortestWindowNights} nights).`); return; }
    try {
      await update.mutateAsync({ id: scan.id, payload: form.toScanUpdatePayload() });
      onDone(true);
    } catch {
      // error surfaced via update.isError below
    }
  }

  return (
    <div className="max-w-3xl">
      <Panel>
        <h2 className="mb-4 text-[17px] font-bold text-ink">Edit what we watch</h2>
        <div className="max-w-xl space-y-6">
          <ProviderSitesFields state={form.state} set={form.set} />
          <DatesFiltersFields state={form.state} set={form.set} />
          <SitePreferencesFields value={form.state.sitePreferences} onChange={(v) => form.set("sitePreferences", v)} />
          <NotificationsFields
            state={form.state}
            set={form.set}
            telegramAvailable={!!user?.has_telegram}
            isAdmin={!!user?.is_admin}
            hasRecgovCredentials={!!user?.has_recgov_credentials}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={onSave} disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save"}
            </Button>
            <Button variant="ghost" onClick={() => onDone(false)} disabled={update.isPending}>Cancel</Button>
            {update.isError && <span role="alert" className="text-sm text-warn">Save failed</span>}
            {error && <span role="alert" className="text-sm text-warn">{error}</span>}
          </div>
        </div>
      </Panel>
    </div>
  );
}
