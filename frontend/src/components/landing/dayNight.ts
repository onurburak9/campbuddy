import { useCallback, useState } from "react";

export const MODE_STORAGE_KEY = "campbuddy.landing.mode";

/** Night from 19:00 to 07:00 on the visitor's own clock. */
export function isNightAt(date: Date): boolean {
  const h = date.getHours();
  return h >= 19 || h < 7;
}

function readStoredMode(): "day" | "night" | null {
  try {
    const v = window.localStorage.getItem(MODE_STORAGE_KEY);
    return v === "day" || v === "night" ? v : null;
  } catch {
    return null;
  }
}

function storeMode(mode: "day" | "night") {
  try {
    window.localStorage.setItem(MODE_STORAGE_KEY, mode);
  } catch {
    // Private windows and blocked storage: the toggle still works for this visit.
  }
}

/**
 * The landing page's day/night mode. A choice the visitor made is
 * remembered on this device; otherwise it follows their clock. This never
 * touches the dashboard's theme setting.
 */
export function useDayNight(now: () => Date = () => new Date()): [boolean, (night: boolean) => void] {
  const [night, setNightState] = useState(() => {
    const stored = readStoredMode();
    return stored ? stored === "night" : isNightAt(now());
  });
  const setNight = useCallback((value: boolean) => {
    setNightState(value);
    storeMode(value ? "night" : "day");
  }, []);
  return [night, setNight];
}
