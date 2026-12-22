import * as React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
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
  server.use(
    http.get("/api/v1/search/recreation-areas/coverage", () => HttpResponse.json([])),
    http.get("/api/v1/search/recreation-areas/resolve", () => HttpResponse.json([{ id: 2991, name: "Yosemite National Park" }])),
    http.get("/api/v1/search/campgrounds/resolve", () => HttpResponse.json([])),
  );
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
  return render(<QueryClientProvider client={qc}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>);
}

const patches: Record<string, unknown>[] = [];
function servePatch(status = 200) {
  patches.length = 0;
  server.use(http.patch("/api/v1/scans/7", async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    patches.push(body);
    return status === 200 ? HttpResponse.json({ ...scan, ...body }) : HttpResponse.json({ detail: "error" }, { status });
  }));
}
const openEditor = () => userEvent.click(screen.getByRole("button", { name: "Edit" }));
function SettingsHost({ initial = scan }: { initial?: Scan }) {
  // Stands in for ScanDetailPanel: holds whether the form is open.
  const [editing, setEditing] = React.useState(false);
  return <SettingsTab scan={initial} editing={editing} onEditingChange={setEditing} />;
}

describe("SettingsTab, the summary", () => {
  beforeEach(() => { mockUser.mockReturnValue(BASE_USER); });

  it("says what it watches in plain words", async () => {
    wrap(<SettingsHost />);
    const watch = screen.getByRole("heading", { name: "What we watch" }).closest("section")!;
    expect(await within(watch).findByText("Yosemite National Park")).toBeInTheDocument();
    expect(within(watch).getByText("Gear").nextSibling).toHaveTextContent("Any");
    expect(within(watch).getByText("Check every").nextSibling).toHaveTextContent("5 min");
    expect(within(watch).getByText("When").nextSibling).toHaveTextContent(/2 nights/);
  });

  it("says what matters at the site", () => {
    const { unmount } = wrap(<SettingsHost />);
    expect(screen.getByText("Site").nextSibling).toHaveTextContent("Any");
    unmount();
    wrap(<SettingsHost initial={{ ...scan, site_preferences: { water: "nice", shade: "must" } }} />);
    expect(screen.getByText("Site").nextSibling).toHaveTextContent("Shade (must-have), Water nearby");
  });

  it("shows where alerts go, with the email masked", () => {
    wrap(<SettingsHost />);
    expect(screen.getByRole("switch", { name: "Email" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("a***@b.c")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Only new openings" })).toHaveAttribute("aria-checked", "true");
  });

  it("saves a switch right away, with no Save button", async () => {
    servePatch();
    wrap(<SettingsHost />);
    expect(screen.queryByRole("button", { name: /save/i })).toBeNull();
    await userEvent.click(screen.getByRole("switch", { name: "Email" }));
    await waitFor(() => expect(patches).toEqual([{ notify_via_email: false }]));
    expect(screen.getByRole("switch", { name: "Email" })).toHaveAttribute("aria-checked", "false");
  });

  it("puts a switch back and says so when the save fails", async () => {
    servePatch(500);
    wrap(<SettingsHost />);
    await userEvent.click(screen.getByRole("switch", { name: "Only new openings" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Couldn't save/);
    expect(screen.getByRole("switch", { name: "Only new openings" })).toHaveAttribute("aria-checked", "true");
  });

  it("points to account settings when Telegram isn't connected", () => {
    mockUser.mockReturnValue({ ...BASE_USER, has_telegram: false });
    wrap(<SettingsHost />);
    expect(screen.getByRole("switch", { name: "Telegram" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "account settings" })).toHaveAttribute("href", "/settings");
  });
});

describe("SettingsTab, editing", () => {
  beforeEach(() => { mockUser.mockReturnValue(BASE_USER); });

  it("saves edits via PATCH and goes back to the summary", async () => {
    servePatch();
    wrap(<SettingsHost />);
    await openEditor();
    const nameInput = screen.getByDisplayValue("Yosemite");
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Yosemite Fall");
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(patches[0]?.name).toBe("Yosemite Fall"));
    expect(await screen.findByRole("status")).toHaveTextContent("Saved");
    expect(screen.getByRole("heading", { name: "What we watch" })).toBeInTheDocument();
  });

  it("edits the site preferences, and clearing them all saves null", async () => {
    servePatch();
    wrap(<SettingsHost initial={{ ...scan, site_preferences: { shade: "must" } }} />);
    await openEditor();
    const likes = screen.getByRole("group", { name: "What would you like at the site?" });
    await userEvent.click(within(likes).getByRole("button", { name: "Shade" }));
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(patches[0]).toHaveProperty("site_preferences", null));
  });

  it("shows 'Save failed' and does not throw when PATCH returns 500", async () => {
    servePatch(500);
    wrap(<SettingsHost />);
    await openEditor();
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(await screen.findByText(/save failed/i)).toBeInTheDocument();
  });

  it("goes back without saving on Cancel", async () => {
    servePatch();
    wrap(<SettingsHost />);
    await openEditor();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("heading", { name: "What we watch" })).toBeInTheDocument();
    expect(patches).toEqual([]);
  });

  it("doesn't undo a switch when the form is saved after it", async () => {
    servePatch();
    const { rerender } = wrap(<SettingsHost />);
    await userEvent.click(screen.getByRole("switch", { name: "Email" }));
    await waitFor(() => expect(patches).toHaveLength(1));
    // The panel hands down the saved scan (useUpdateScan writes it to the cache).
    const qc = new QueryClient();
    rerender(<QueryClientProvider client={qc}><MemoryRouter><SettingsHost initial={{ ...scan, notify_via_email: false }} /></MemoryRouter></QueryClientProvider>);
    await openEditor();
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(patches).toHaveLength(2));
    expect(patches[1].notify_via_email).not.toBe(true);
  });

  it("hides the auto-hold toggle from non-admins", async () => {
    wrap(<SettingsHost />);
    await openEditor();
    expect(screen.queryByRole("switch", { name: /auto-hold in cart/i })).not.toBeInTheDocument();
  });

  it("lets an admin turn auto-hold on and sends auto_book=true on save", async () => {
    mockUser.mockReturnValue({ ...BASE_USER, is_admin: true, has_recgov_credentials: true });
    servePatch();
    wrap(<SettingsHost />);
    await openEditor();
    await userEvent.click(screen.getByRole("switch", { name: /auto-hold in cart/i }));
    await userEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(patches[0]?.auto_book).toBe(true));
  });

  it("pre-fills the toggle from the scan's auto_book", async () => {
    mockUser.mockReturnValue({ ...BASE_USER, is_admin: true, has_recgov_credentials: true });
    wrap(<SettingsHost initial={{ ...scan, auto_book: true }} />);
    await openEditor();
    expect(screen.getByRole("switch", { name: /auto-hold in cart/i })).toHaveAttribute("aria-checked", "true");
  });
});
