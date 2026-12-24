import { describe, it, expect, vi, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../test/server";
import { fetchApi } from "./client";
import type { ApiError as _ApiError } from "./client";

describe("fetchApi", () => {
  it("prepends /api/v1 and returns parsed JSON", async () => {
    server.use(http.get("/api/v1/scans", () => HttpResponse.json([{ id: 1 }])));
    const data = await fetchApi<{ id: number }[]>("/scans");
    expect(data).toEqual([{ id: 1 }]);
  });

  it("throws ApiError with status on 4xx", async () => {
    server.use(
      http.get("/api/v1/scans", () =>
        HttpResponse.json({ detail: "nope" }, { status: 403 })
      )
    );
    await expect(fetchApi("/scans")).rejects.toMatchObject({
      name: "ApiError",
      status: 403,
    });
  });

  it("says to wait when the sign-in limit is hit (nginx answers 429 in HTML)", async () => {
    server.use(http.post("/api/v1/auth/login", () => new HttpResponse("<html>429 Too Many Requests</html>", { status: 429 })));
    await expect(fetchApi("/auth/login", { method: "POST" })).rejects.toMatchObject({
      status: 429,
      message: "Too many tries. Wait a minute, then try again.",
    });
  });

  it("returns undefined for 204 No Content", async () => {
    server.use(http.delete("/api/v1/scans/1", () => new HttpResponse(null, { status: 204 })));
    const out = await fetchApi("/scans/1", { method: "DELETE" });
    expect(out).toBeUndefined();
  });

  describe("on a 401 outside /auth", () => {
    afterEach(() => vi.unstubAllGlobals());

    function stubLocation(href: string) {
      const url = new URL(href, "http://localhost");
      const assign = vi.fn();
      vi.stubGlobal("location", {
        href: url.href, origin: url.origin, pathname: url.pathname, search: url.search, hash: url.hash, assign,
      });
      return assign;
    }

    it("bounces to login, remembering the current page", async () => {
      const assign = stubLocation("/scans/22/results?x=1");
      server.use(http.get("/api/v1/scans/22", () => new HttpResponse(null, { status: 401 })));
      await expect(fetchApi("/scans/22")).rejects.toMatchObject({ status: 401 });
      expect(assign).toHaveBeenCalledWith("/login?from=%2Fscans%2F22%2Fresults%3Fx%3D1");
    });

    it("bounces to plain /login from the dashboard", async () => {
      const assign = stubLocation("/dashboard");
      server.use(http.get("/api/v1/scans", () => new HttpResponse(null, { status: 401 })));
      await expect(fetchApi("/scans")).rejects.toMatchObject({ status: 401 });
      expect(assign).toHaveBeenCalledWith("/login");
    });

    it("doesn't bounce when already on /login", async () => {
      const assign = stubLocation("/login?from=%2Fsettings");
      server.use(http.get("/api/v1/scans", () => new HttpResponse(null, { status: 401 })));
      await expect(fetchApi("/scans")).rejects.toMatchObject({ status: 401 });
      expect(assign).not.toHaveBeenCalled();
    });
  });
});
