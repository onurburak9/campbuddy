import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { server } from "../../test/server";

const navigate = vi.fn();
const mockUser = vi.fn((): { email: string; is_admin: boolean } => ({ email: "admin@e.com", is_admin: true }));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ user: mockUser(), logout: vi.fn() }) }));
vi.mock("../../contexts/ModeContext", () => ({ useMode: () => ({ mode: "day", setSetting: vi.fn() }) }));
vi.mock("react-router-dom", async (orig) => ({
  ...(await orig<typeof import("react-router-dom")>()),
  useNavigate: () => navigate,
}));

import { AdminPage } from "./AdminPage";

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter><AdminPage /></MemoryRouter>
    </QueryClientProvider>
  );
}

describe("AdminPage", () => {
  it("renders the Users tab by default", () => {
    server.use(
      http.get("/api/v1/admin/users", () => HttpResponse.json([])),
      http.get("/api/v1/admin/scans", () => HttpResponse.json([])),
    );
    renderPage();
    expect(screen.getByRole("tab", { name: "Users" })).toHaveAttribute("aria-selected", "true");
  });

  it("switches to the Scans tab on click", async () => {
    server.use(
      http.get("/api/v1/admin/users", () => HttpResponse.json([])),
      http.get("/api/v1/admin/scans", () => HttpResponse.json([])),
    );
    renderPage();
    await userEvent.click(screen.getByRole("tab", { name: "Scans" }));
    expect(await screen.findByText("No scans found.")).toBeInTheDocument();
  });

  it("redirects to the dashboard when the user is not an admin", () => {
    mockUser.mockReturnValue({ email: "a@e.com", is_admin: false });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/admin"]}>
          <Routes>
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/dashboard" element={<div>home</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );
    expect(screen.getByText("home")).toBeInTheDocument();
    mockUser.mockReturnValue({ email: "admin@e.com", is_admin: true });
  });
});

describe("AdminPage, finding one user's scans", () => {
  const USERS = [{ id: 2, email: "mae@e.com", is_admin: false, scan_limit: 5, scans_used: 1, has_telegram: false, created_at: "2026-01-01T00:00:00Z" }];
  const scan = (id: number, user_id: number, name: string) => ({
    id, user_id, user_email: user_id === 2 ? "mae@e.com" : "jo@e.com", provider: "RecreationDotGov", name, status: "active",
    polling_interval: 300, auto_book: false, created_at: "2026-01-01T00:00:00Z", last_run_at: null, next_run_at: null, checks_ok_24h: null, failing: false,
  });
  function Where() {
    const { search } = useLocation();
    return <div data-testid="where">{search}</div>;
  }
  function renderAt(url: string) {
    server.use(
      http.get("/api/v1/admin/users", () => HttpResponse.json(USERS)),
      http.get("/api/v1/admin/scans", () => HttpResponse.json([scan(1, 2, "Mae's trip"), scan(2, 3, "Jo's trip")])),
    );
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[url]}><AdminPage /><Where /></MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it("goes from a user's id to their scans, with the filter in the URL", async () => {
    renderAt("/admin");
    await userEvent.click(await screen.findByRole("button", { name: "Show scans for user #2" }));
    expect(screen.getByTestId("where")).toHaveTextContent("?tab=scans&owner=2");
    expect(screen.getByRole("tab", { name: "Scans" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText("Mae's trip")).toBeInTheDocument();
    expect(screen.queryByText("Jo's trip")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Clear the filter for user #2" }));
    expect(screen.getByTestId("where")).toHaveTextContent(/^\?tab=scans$/);
    expect(screen.getByText("Jo's trip")).toBeInTheDocument();
  });

  it("opens straight on a filtered list from a shared link", async () => {
    renderAt("/admin?tab=scans&owner=3");
    expect(await screen.findByText("Jo's trip")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).queryByText("Mae's trip")).not.toBeInTheDocument();
  });
});
