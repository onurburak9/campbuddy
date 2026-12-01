import { describe, it, expect } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../test/server";
import { AuthProvider } from "../../contexts/AuthContext";
import { ModeProvider } from "../../contexts/ModeContext";
import { HomeRoute } from "./HomeRoute";

function LoginProbe() {
  const { state } = useLocation();
  return <div>login page from={(state as { from?: string } | null)?.from ?? "none"}</div>;
}

function renderHome(path = "/") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <ModeProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/login" element={<LoginProbe />} />
              <Route element={<HomeRoute><div>dashboard</div></HomeRoute>}>
                <Route path="/" element={null} />
                <Route path="/scans/:scanId/:tab?" element={null} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ModeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe("HomeRoute", () => {
  it("shows the landing page when unauthenticated", async () => {
    server.use(http.get("/api/v1/auth/me", () => new HttpResponse(null, { status: 401 })));
    renderHome();
    // The landing headline depends on day/night mode; either one means the landing page rendered.
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveAccessibleName(/Less refreshing|Close the tab/));
    expect(screen.queryByText("dashboard")).not.toBeInTheDocument();
  });

  it("shows the dashboard when authenticated", async () => {
    server.use(http.get("/api/v1/auth/me", () =>
      HttpResponse.json({ id: 1, email: "a@b.c", scan_limit: 5, scans_used: 0 })));
    renderHome();
    await waitFor(() => expect(screen.getByText("dashboard")).toBeInTheDocument());
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it("sends signed-out visitors to a scan URL to login, remembering it", async () => {
    server.use(http.get("/api/v1/auth/me", () => new HttpResponse(null, { status: 401 })));
    renderHome("/scans/22/results");
    await waitFor(() => expect(screen.getByText("login page from=/scans/22/results")).toBeInTheDocument());
    expect(screen.queryByText("dashboard")).not.toBeInTheDocument();
  });

  it("shows the dashboard on a scan URL when authenticated", async () => {
    server.use(http.get("/api/v1/auth/me", () =>
      HttpResponse.json({ id: 1, email: "a@b.c", scan_limit: 5, scans_used: 0 })));
    renderHome("/scans/22");
    await waitFor(() => expect(screen.getByText("dashboard")).toBeInTheDocument());
  });
});
