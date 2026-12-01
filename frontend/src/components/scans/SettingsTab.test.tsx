import { describe, it, expect, vi, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../test/server";

const BASE_USER = { id: 1, email: "a@b.c", scan_limit: 5, scans_used: 0, has_telegram: true };
const mockUser = vi.fn((): Record<string, unknown> => BASE_USER);
vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ user: mockUser() }),
}));
import type { Scan } from "../../types";
import { SettingsTab } from "./SettingsTab";

// Recreation Area coverage (GET /search/recreation-areas/coverage) is fetched
// by the scan form and Configuration card; these tests don't exercise it.
beforeEach(() => {
  server.use(http.get("/api/v1/search/recreation-areas/coverage", () => HttpResponse.json([])));
});

const scan: Scan = {
  id: 7, user_id: 1, provider: "RecreationDotGov", name: "Yosemite", status: "active",
  polling_interval: 300, rec_area_ids: [2991], campground_ids: null, campsite_ids: null,
  search_windows: [{ start_date: "2026-07-01", end_date: "2026-07-03", expired: false }], nights: 2,
  days_of_week: null, weekends_only: false, equipment_types: null, notify_via_email: true,
  notify_via_telegram: false, notify_on_new_only: true, auto_book: false, created_at: "2026-06-01T00:00:00Z", last_run_at: null,
};

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("SettingsTab", () => {
  beforeEach(() => { mockUser.mockReturnValue(BASE_USER); });

  it("saves edits via PATCH", async () => {
    let patched: any = null;
    server.use(http.patch("/api/v1/scans/7", async ({ request }) => {
      patched = await request.json();
      return HttpResponse.json({ ...scan, name: patched.name });
    }));
    wrap(<SettingsTab scan={scan} />);
    const nameInput = screen.getByDisplayValue("Yosemite");
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Yosemite Fall");
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(patched?.name).toBe("Yosemite Fall"));
  });

  it("shows 'Save failed' and does not throw when PATCH returns 500", async () => {
    server.use(http.patch("/api/v1/scans/7", () => HttpResponse.json({ detail: "error" }, { status: 500 })));
    wrap(<SettingsTab scan={scan} />);
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(await screen.findByText(/save failed/i)).toBeInTheDocument();
  });

  it("sends notify_via_email=false when toggling the email switch off", async () => {
    let patched: any = null;
    server.use(http.patch("/api/v1/scans/7", async ({ request }) => {
      patched = await request.json();
      return HttpResponse.json({ ...scan, ...patched });
    }));
    wrap(<SettingsTab scan={scan} />);
    await userEvent.click(screen.getByRole("switch", { name: /notify via email/i }));
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(patched?.notify_via_email).toBe(false));
  });

  it("hides the auto-hold toggle from non-admins", () => {
    wrap(<SettingsTab scan={scan} />);
    expect(screen.queryByRole("switch", { name: /auto-hold in cart/i })).not.toBeInTheDocument();
  });

  it("lets an admin turn auto-hold on and sends auto_book=true on save", async () => {
    mockUser.mockReturnValue({ ...BASE_USER, is_admin: true, has_recgov_credentials: true });
    let patched: any = null;
    server.use(http.patch("/api/v1/scans/7", async ({ request }) => {
      patched = await request.json();
      return HttpResponse.json({ ...scan, ...patched });
    }));
    wrap(<SettingsTab scan={scan} />);
    await userEvent.click(screen.getByRole("switch", { name: /auto-hold in cart/i }));
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(patched?.auto_book).toBe(true));
  });

  it("pre-fills the toggle from the scan's auto_book", () => {
    mockUser.mockReturnValue({ ...BASE_USER, is_admin: true, has_recgov_credentials: true });
    wrap(<SettingsTab scan={{ ...scan, auto_book: true }} />);
    expect(screen.getByRole("switch", { name: /auto-hold in cart/i })).toHaveAttribute("aria-checked", "true");
  });
});
