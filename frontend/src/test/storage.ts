import { vi } from "vitest";

type StorageMethod = "getItem" | "setItem" | "removeItem";

/**
 * Makes localStorage throw, like a private window or blocked site data. Spies on
 * whichever storage is live: jsdom's Storage, or the plain stand-in setup.ts
 * installs on Node versions whose own localStorage is incomplete. Undo it with
 * vi.restoreAllMocks().
 */
export function blockStorage(...methods: StorageMethod[]) {
  const target = localStorage instanceof Storage ? Storage.prototype : localStorage;
  for (const method of methods.length ? methods : (["getItem", "setItem", "removeItem"] as const)) {
    vi.spyOn(target, method).mockImplementation(() => {
      throw new Error("storage blocked");
    });
  }
}
