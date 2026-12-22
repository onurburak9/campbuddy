import { useState, useCallback } from "react";
import type { EquipmentType, Scan, ScanCreatePayload, ScanUpdatePayload, SearchWindow, SitePreferences } from "../../types";

export interface SelectedItem {
  id: number;
  name: string;
}

export interface ScanFormState {
  name: string;
  provider: string;
  recAreaIds: SelectedItem[];
  campgroundIds: SelectedItem[];
  campsiteIds: SelectedItem[];
  windows: SearchWindow[];
  nights: number;
  daysOfWeek: number[];
  weekendsOnly: boolean;
  equipmentTypes: EquipmentType[];
  sitePreferences: SitePreferences;
  pollingInterval: number;
  notifyEmail: boolean;
  notifyTelegram: boolean;
  notifyNewOnly: boolean;
  autoBook: boolean;
}

export type Setter = <K extends keyof ScanFormState>(key: K, value: ScanFormState[K]) => void;

function idsAsFallbackItems(ids: number[] | null | undefined): SelectedItem[] {
  return (ids ?? []).map((id) => ({ id, name: `ID ${id}` }));
}

function fromScan(scan?: Scan): ScanFormState {
  return {
    name: scan?.name ?? "",
    provider: scan?.provider ?? "RecreationDotGov",
    recAreaIds: idsAsFallbackItems(scan?.rec_area_ids),
    campgroundIds: idsAsFallbackItems(scan?.campground_ids),
    campsiteIds: idsAsFallbackItems(scan?.campsite_ids),
    windows: scan?.search_windows ?? [],
    nights: scan?.nights ?? 1,
    daysOfWeek: scan?.days_of_week ?? [],
    weekendsOnly: scan?.weekends_only ?? false,
    equipmentTypes: scan?.equipment_types ?? [],
    sitePreferences: scan?.site_preferences ?? {},
    pollingInterval: scan?.polling_interval ?? 300,
    notifyEmail: scan?.notify_via_email ?? true,
    notifyTelegram: scan?.notify_via_telegram ?? false,
    notifyNewOnly: scan?.notify_on_new_only ?? true,
    autoBook: scan?.auto_book ?? false,
  };
}

export function useScanFormState(scan?: Scan) {
  const [state, setState] = useState<ScanFormState>(() => fromScan(scan));

  const set = useCallback(<K extends keyof ScanFormState>(key: K, value: ScanFormState[K]) => {
    setState((prev) => ({ ...prev, [key]: value }));
  }, []);

  const toScanCreatePayload = (): ScanCreatePayload => ({
    provider: state.provider,
    name: state.name.trim() || null,
    polling_interval: state.pollingInterval,
    rec_area_ids: state.recAreaIds.length ? state.recAreaIds.map((i) => i.id) : null,
    campground_ids: state.campgroundIds.length ? state.campgroundIds.map((i) => i.id) : null,
    campsite_ids: state.campsiteIds.length ? state.campsiteIds.map((i) => i.id) : null,
    search_windows: state.windows,
    nights: Math.max(1, state.nights),
    days_of_week: state.daysOfWeek.length ? state.daysOfWeek : null,
    weekends_only: state.weekendsOnly,
    equipment_types: state.equipmentTypes.length ? state.equipmentTypes : null,
    site_preferences: Object.keys(state.sitePreferences).length ? state.sitePreferences : null,
    notify_via_email: state.notifyEmail,
    notify_via_telegram: state.notifyTelegram,
    notify_on_new_only: state.notifyNewOnly,
    auto_book: state.autoBook,
  });

  const toScanUpdatePayload = (): ScanUpdatePayload => {
    const { provider: _omit, auto_book, ...rest } = toScanCreatePayload();
    // Only send auto_book when the user changed it. Echoing a stale cached
    // value (e.g. after clearing the Recreation.gov login turned it off
    // server-side) would otherwise fail the whole save.
    return auto_book === (scan?.auto_book ?? false) ? rest : { ...rest, auto_book };
  };

  return { state, set, toScanCreatePayload, toScanUpdatePayload };
}
