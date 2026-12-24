export type ScanStatus = "active" | "paused" | "completed";
export type RunOutcome = "success" | "no_results" | "error";
export type EquipmentType = "tent" | "rv" | "trailer" | "vehicle" | "horse";

export interface User {
  id: number;
  email: string;
  scan_limit: number;
  scans_used: number;
  has_telegram: boolean;
  is_admin: boolean;
  /** Both a Recreation.gov email and password are stored — required for auto-hold. */
  has_recgov_credentials: boolean;
}

export interface ScanStats {
  sites_found: number;
  in_cart: number;
  total_runs: number;
  success_rate: number; // 0–100
  hit_rate: number; // 0–100
  next_run_at: string | null;
  last_run_duration_seconds: number | null;
}

export interface DailyStatsBucket {
  date: string; // ISO date YYYY-MM-DD, UTC day
  runs: number;
  successes: number;
  no_results: number;
  errors: number;
  new_sites: number;
}

export interface SearchWindow {
  start_date: string; // ISO date YYYY-MM-DD
  end_date: string;
}

export interface ScanSearchWindow extends SearchWindow {
  expired: boolean;
}

export type SitePreference = "shade" | "water" | "level" | "drive_in" | "pets" | "electric";
/** What the camper wants at the site. A missed "must" lists the site last; it's still sent. */
export type SitePreferences = Partial<Record<SitePreference, "must" | "nice">>;

export interface Scan {
  id: number;
  user_id: number;
  provider: string;
  name: string | null;
  status: ScanStatus;
  polling_interval: number;
  rec_area_ids: number[] | null;
  campground_ids: number[] | null;
  campsite_ids: number[] | null;
  search_windows: ScanSearchWindow[];
  nights: number;
  days_of_week: number[] | null;
  weekends_only: boolean;
  equipment_types: EquipmentType[] | null;
  /** Null when the scan has none. */
  site_preferences?: SitePreferences | null;
  notify_via_email: boolean;
  notify_via_telegram: boolean;
  notify_on_new_only: boolean;
  /** Auto-hold: add matching sites to the user's Recreation.gov cart. Admin-only for now. */
  auto_book: boolean;
  created_at: string;
  /** When the newest run started; null before the first run. */
  last_run_at: string | null;
}

export interface ScanRun {
  id: number;
  scan_id: number;
  started_at: string;
  finished_at: string | null;
  outcome: RunOutcome | null;
  sites_found: number;
  error_message: string | null;
}

export interface ScanResult {
  id: number;
  scan_run_id: number;
  scan_id: number;
  campsite_id: string;
  facility_id: string | null;
  facility_name: string;
  recreation_area_id: string | null;
  recreation_area: string | null;
  site_name: string;
  campsite_type: string;
  booking_date: string;
  booking_end_date: string;
  booking_url: string;
  first_seen_at: string;
  last_seen_at: string;
  is_available: boolean;
  cart_added: boolean;
  /** Why the cart-add failed. Null when it succeeded or was never attempted. */
  cart_error?: string | null;
  notified: boolean;
  notified_at?: string | null;
  cart_added_at?: string | null;
}

export interface ScanCreatePayload {
  provider: string;
  name?: string | null;
  polling_interval: number;
  rec_area_ids?: number[] | null;
  campground_ids?: number[] | null;
  campsite_ids?: number[] | null;
  search_windows: SearchWindow[];
  nights: number;
  days_of_week?: number[] | null;
  weekends_only: boolean;
  equipment_types?: EquipmentType[] | null;
  site_preferences?: SitePreferences | null;
  notify_via_email: boolean;
  notify_via_telegram: boolean;
  notify_on_new_only: boolean;
  auto_book?: boolean;
}

export type ScanUpdatePayload = Partial<Omit<ScanCreatePayload, "provider">>;

export interface Profile {
  id: number;
  email: string;
  telegram_chat_id: string | null;
  recreationgov_email: string | null;
  scan_limit: number;
}

export interface ProfileUpdatePayload {
  email?: string;
  telegram_chat_id?: string;
  recreationgov_email?: string;
  recreationgov_password?: string;
  /** Required by the API when email changes. */
  current_password?: string;
}

export interface AdminUser {
  id: number;
  email: string;
  is_admin: boolean;
  scan_limit: number;
  scans_used: number;
  has_telegram: boolean;
  created_at: string;
}

export interface AdminScan {
  id: number;
  user_id: number;
  user_email: string;
  provider: string;
  name: string | null;
  status: ScanStatus;
  polling_interval: number;
  auto_book: boolean;
  created_at: string;
  last_run_at: string | null;
  next_run_at: string | null;
  /** Percent of finished checks in the last 24h that went through; null without any. */
  checks_ok_24h: number | null;
  failing: boolean;
}

export interface AdminCartSummary {
  days: number;
  added: number;
  failed: number;
  not_tried: number;
  reasons: { reason: string; count: number }[];
}

export interface AdminConfig {
  /** Null when Grafana isn't set up; the log links are hidden then. */
  grafana_url: string | null;
  grafana_logs_datasource_uid: string;
  grafana_logs_container: string;
}

export interface AdminScanDetail extends Scan {
  user_email: string;
}

export const PROVIDERS = [
  "RecreationDotGov", "Yellowstone", "GoingToCamp", "ReserveCalifornia",
  "AlabamaStateParks", "ArizonaStateParks", "FloridaStateParks",
  "MinnesotaStateParks", "MissouriStateParks", "OhioStateParks",
  "VirginiaStateParks", "NorthernTerritory", "FairfaxCountyParks",
  "MaricopaCountyParks", "OregonMetro", "RecreationDotGovTicket",
  "RecreationDotGovTimedEntry", "RecreationDotGovDailyTicket",
  "RecreationDotGovDailyTimedEntry",
] as const;
