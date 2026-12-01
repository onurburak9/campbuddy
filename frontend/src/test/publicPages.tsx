import { http, HttpResponse } from "msw";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "./server";
import { AuthProvider } from "../contexts/AuthContext";
import { ModeProvider } from "../contexts/ModeContext";
import { AppRoutes } from "../App";

/**
 * Helpers for tests of routing and of the public pages' top bar and footer.
 * They mount the app's real routes, with the site-wide mode. Test files that use them should mock the
 * dashboard and the landing page's 3D scene at the top of the file, where
 * vi.mock hoists (it doesn't from a helper like this one):
 *
 *   vi.mock("<path>/components/layout/DashboardLayout", () => ({ DashboardLayout: () => <div>dashboard</div> }));
 *   vi.mock("<path>/components/landing/scene/CampsiteScene", () => ({ default: () => null }));
 */

/** Answers the session check as the API would for a signed-in or signed-out visitor. */
export function mockSession(signedIn: boolean) {
  server.use(
    http.get("/api/v1/auth/me", () =>
      signedIn
        ? HttpResponse.json({ id: 1, email: "a@b.c", scan_limit: 5, scans_used: 0 })
        : new HttpResponse(null, { status: 401 }),
    ),
  );
}

/** Shows where a redirect to /login came from, so tests can check sign-in returns there. */
function LoginProbe() {
  const { state } = useLocation();
  return <div>login page from={(state as { from?: string } | null)?.from ?? "none"}</div>;
}

/**
 * Mounts the app's routes at `path`. With `probeLogin`, /login is replaced by
 * a probe that shows where the visitor was sent from.
 */
export function renderApp(path: string, { probeLogin = false }: { probeLogin?: boolean } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <ModeProvider>
          <MemoryRouter initialEntries={[path]}>
            {probeLogin ? (
              <Routes>
                <Route path="/login" element={<LoginProbe />} />
                <Route path="*" element={<AppRoutes />} />
              </Routes>
            ) : (
              <AppRoutes />
            )}
          </MemoryRouter>
        </ModeProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

export const mainNav = () => within(screen.getByRole("navigation", { name: "Main" }));

/** The landing page's headline, in either mode. */
export const LANDING_HEADLINE = /Less refreshing|Close the tab/;
