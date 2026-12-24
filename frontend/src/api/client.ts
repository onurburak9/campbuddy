import { loginUrlFor } from "../lib/loginRedirect";

const BASE = "/api/v1";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function fetchApi<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
    ...options,
  });

  if (res.status === 401 && !path.startsWith("/auth")) {
    // Session expired — bounce to login, remembering the page so sign-in returns to it.
    if (typeof window !== "undefined" && window.location.pathname !== "/login") {
      const { pathname, search, hash } = window.location;
      window.location.assign(loginUrlFor(`${pathname}${search}${hash}`));
    }
    throw new ApiError(401, "Unauthorized");
  }

  // nginx limits the sign-in endpoints and answers in HTML (#155).
  if (res.status === 429) throw new ApiError(429, "Too many tries. Wait a minute, then try again.");

  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      if (body?.detail) detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, detail);
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}
