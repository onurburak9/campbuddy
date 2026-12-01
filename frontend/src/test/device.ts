import { vi } from "vitest";
import { act } from "@testing-library/react";

/**
 * Stubs window.matchMedia as a device whose setting is night (prefers dark) or
 * day. `switchTo` changes the setting and fires the change listeners, like the
 * OS switching at sunset. Undo it with vi.unstubAllGlobals().
 */
export function mockDevice(night: boolean) {
  let dark = night;
  const listeners = new Set<(e: MediaQueryListEvent) => void>();
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return query.includes("dark") ? dark : !dark;
    },
    media: query,
    addEventListener: (_type: string, listener: (e: MediaQueryListEvent) => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: (e: MediaQueryListEvent) => void) => listeners.delete(listener),
  }));
  return {
    switchTo(mode: "day" | "night") {
      dark = mode === "night";
      act(() => listeners.forEach((l) => l({ matches: dark } as MediaQueryListEvent)));
    },
  };
}
