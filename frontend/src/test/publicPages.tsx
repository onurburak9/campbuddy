import { http, HttpResponse } from "msw";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "./server";
import { AuthProvider } from "../contexts/AuthContext";
import { ModeProvider } from "../contexts/ModeContext";
import { HomeRoute } from "../components/auth/HomeRoute";
import { LoginPage } from "../components/auth/LoginPage";
import { RegisterPage } from "../components/auth/RegisterPage";
import { ForgotPasswordPage } from "../components/auth/ForgotPasswordPage";
import { ResetPasswordPage } from "../components/auth/ResetPasswordPage";
import { PrivacyPage } from "../components/landing/PrivacyPage";
import { DesignPage } from "../components/design/DesignPage";

/**
 * Helpers for tests of the public pages' top bar and footer. Files that render
 * "/" signed out get the landing page, so they should mock its 3D scene:
 * vi.mock("../landing/scene/CampsiteScene", ...) as LandingPage.test does.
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

/** The public routes as App.tsx wires them (mode included), with a stand-in for the dashboard at "/". */
export function renderPublicPage(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <ModeProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/" element={<HomeRoute><div>dashboard</div></HomeRoute>} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/design" element={<DesignPage />} />
            </Routes>
          </MemoryRouter>
        </ModeProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

export const mainNav = () => within(screen.getByRole("navigation", { name: "Main" }));

/** The landing page's headline, in either mode. */
export const LANDING_HEADLINE = /Less refreshing|Close the tab/;
