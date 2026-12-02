import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Mode } from "../styles/tokens";

/**
 * Day and night for the whole site: the landing page, the auth pages and the
 * app. It follows the device (prefers-color-scheme) until the visitor picks
 * Day or Night; that pick is remembered on this device. The mode is set as
 * data-mode on <html>, which selects the design tokens in index.css.
 */

/** What the visitor chose: follow the device, or always day or always night. */
export type ModeSetting = "system" | Mode;

/** Holds "day" or "night" once the visitor picks. No key means "follow the device". */
export const MODE_KEY = "campbuddy.mode";
/** Keys from before one site-wide mode (#112), carried over once and then removed. */
export const OLD_LANDING_KEY = "campbuddy.landing.mode";
export const OLD_THEME_KEY = "theme";

const DEVICE_QUERY = "(prefers-color-scheme: dark)";

function deviceMode(): Mode {
  return window.matchMedia?.(DEVICE_QUERY).matches ? "night" : "day";
}

function isMode(value: unknown): value is Mode {
  return value === "day" || value === "night";
}

// Private windows and blocked storage throw. The mode then still works for
// this visit; it just isn't remembered.
function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function remove(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // see read()
  }
}

/**
 * Reads the visitor's setting, carrying over the two older keys the first time:
 * - The landing page's day/night was only written when someone clicked its
 *   toggle, so it's a real pick and is kept.
 * - The dashboard's `theme` was written on every visit, set to the device's
 *   setting unless someone toggled it. It's kept only where it differs from
 *   the device. Where it matches, it most likely was never a pick, so the
 *   visitor goes back to following the device (which shows the same thing).
 * The landing key wins when both exist. Old keys are removed once carried over.
 */
export function loadModeSetting(): ModeSetting {
  const stored = read(MODE_KEY);
  if (isMode(stored)) {
    remove(OLD_LANDING_KEY);
    remove(OLD_THEME_KEY);
    return stored;
  }

  const landing = read(OLD_LANDING_KEY);
  const theme = read(OLD_THEME_KEY);
  const fromTheme = theme === "dark" ? "night" : theme === "light" ? "day" : null;
  const carried = isMode(landing) ? landing : fromTheme !== deviceMode() ? fromTheme : null;

  // Keep the old keys if the new one couldn't be written, so nothing is lost.
  if (carried && !write(MODE_KEY, carried)) return carried;
  remove(OLD_LANDING_KEY);
  remove(OLD_THEME_KEY);
  return carried ?? "system";
}

interface ModeCtx {
  /** What the visitor chose. */
  setting: ModeSetting;
  /** What the site shows now: the setting, or the device's mode for "system". */
  mode: Mode;
  /** Day or Night is remembered; "system" forgets the pick and follows the device again. */
  setSetting: (setting: ModeSetting) => void;
}

const Ctx = createContext<ModeCtx | null>(null);

export function ModeProvider({ children }: { children: ReactNode }) {
  const [setting, setSettingState] = useState<ModeSetting>(loadModeSetting);
  const [device, setDevice] = useState<Mode>(deviceMode);

  // Follow the device live, so "Match my device" switches when the OS does.
  useEffect(() => {
    const query = window.matchMedia?.(DEVICE_QUERY);
    if (!query) return;
    const onChange = (e: MediaQueryListEvent) => setDevice(e.matches ? "night" : "day");
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const mode = setting === "system" ? device : setting;

  // Before paint, so a page never flashes the other mode on a change.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.mode = mode;
    return () => {
      delete root.dataset.mode;
    };
  }, [mode]);

  const setSetting = useCallback((next: ModeSetting) => {
    setSettingState(next);
    if (next === "system") remove(MODE_KEY);
    else write(MODE_KEY, next);
  }, []);

  const value = useMemo(() => ({ setting, mode, setSetting }), [setting, mode, setSetting]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMode(): ModeCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useMode must be used within ModeProvider");
  return ctx;
}

/**
 * Just the current mode, for things that only read it, such as picking a day
 * or night picture. Outside a ModeProvider (some component tests) it's day.
 */
export function useCurrentMode(): Mode {
  return useContext(Ctx)?.mode ?? "day";
}
