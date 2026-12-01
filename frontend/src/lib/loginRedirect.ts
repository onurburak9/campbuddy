import type { Location } from "react-router-dom";

/** Router state carried to /login so sign-in can return to the page the visitor wanted. */
export interface LoginRedirectState {
  from?: string;
}

/** The path (with query and hash) of a location, to pass as `state.from`. */
export function locationPath(location: Pick<Location, "pathname" | "search" | "hash">): string {
  return `${location.pathname}${location.search}${location.hash}`;
}

/**
 * Where to go after signing in. Only in-app paths are allowed, so a crafted
 * `from` can't send people to another site: it must start with a single "/"
 * and still resolve to this origin (which rules out `//evil.com`, `/\evil.com`,
 * and tab/newline tricks the URL parser would strip). Anything else gives "/".
 */
export function safeRedirectPath(from: unknown): string {
  if (typeof from !== "string" || !from.startsWith("/") || from.startsWith("//")) return "/";
  try {
    const origin = window.location.origin;
    const url = new URL(from, origin);
    if (url.origin !== origin) return "/";
    if (url.pathname === "/login") return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}

/** The safe post-login path from a /login location's router state. */
export function loginRedirectTarget(state: unknown): string {
  return safeRedirectPath((state as LoginRedirectState | null)?.from);
}
