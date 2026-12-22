import type { SitePreference, SitePreferences } from "../types";

/** What a camper can ask for at the site. The keys are PREFERENCE_KEYS in core/site_fit.py. */
export const SITE_PREFERENCE_OPTIONS: { value: SitePreference; label: string }[] = [
  { value: "shade", label: "Shade" },
  { value: "water", label: "Water nearby" },
  { value: "level", label: "Level driveway" },
  { value: "drive_in", label: "Drive-in parking" },
  { value: "pets", label: "Pets allowed" },
  { value: "electric", label: "Electric hookup" },
];

/** "Shade (must-have), Water nearby", or "Any" when nothing was asked for. */
export function describeSitePreferences(prefs: SitePreferences | null | undefined): string {
  return SITE_PREFERENCE_OPTIONS
    .filter(({ value }) => prefs?.[value])
    .map(({ value, label }) => (prefs?.[value] === "must" ? `${label} (must-have)` : label))
    .join(", ") || "Any";
}
