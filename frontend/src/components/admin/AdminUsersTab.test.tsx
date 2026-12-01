import { describe, it, expect, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../test/server";
import { AdminUsersTab } from "./AdminUsersTab";

function renderTab() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><AdminUsersTab /></QueryClientProvider>);
}

describe("AdminUsersTab", () => {
  it("renders a row per user with scan counts and role", async () => {
    server.use(http.get("/api/v1/admin/users", () => HttpResponse.json([
      { id: 1, email: "admin@e.com", is_admin: true, scan_limit: 5, scans_used: 2, has_telegram: true, created_at: "2026-01-01T00:00:00Z" },
      { id: 2, email: "user@e.com", is_admin: false, scan_limit: 5, scans_used: 0, has_telegram: false, created_at: "2026-01-02T00:00:00Z" },
    ])));
    renderTab();
    // Addresses are masked; the role, scans and Telegram read plainly.
    expect(await screen.findByText("a***@e.com")).toBeInTheDocument();
    expect(screen.getByText("u***@e.com")).toBeInTheDocument();
    expect(screen.queryByText("admin@e.com")).not.toBeInTheDocument();
    expect(screen.getByText("2 / 5")).toHaveClass("font-code");
    expect(screen.getByText("Admin")).toHaveClass("text-info");
    expect(screen.getByText("Camper")).toHaveClass("text-soft");
    expect(screen.getByText("Connected")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("shows an empty state when there are no users", async () => {
    server.use(http.get("/api/v1/admin/users", () => HttpResponse.json([])));
    renderTab();
    expect(await screen.findByText("No users found.")).toBeInTheDocument();
  });

  it("shows an error state when the fetch fails", async () => {
    server.use(http.get("/api/v1/admin/users", () => new HttpResponse(null, { status: 500 })));
    renderTab();
    expect(await screen.findByText("Failed to load users.")).toBeInTheDocument();
  });
});

describe("AdminUsersTab, ids", () => {
  it("shows each user's id, which opens their scans", async () => {
    server.use(http.get("/api/v1/admin/users", () => HttpResponse.json([
      { id: 7, email: "mae@gmail.com", is_admin: false, scan_limit: 5, scans_used: 1, has_telegram: false, created_at: "2026-01-01T00:00:00Z" },
      { id: 8, email: "max@gmail.com", is_admin: false, scan_limit: 5, scans_used: 0, has_telegram: false, created_at: "2026-01-01T00:00:00Z" },
    ])));
    const onShowScans = vi.fn();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><AdminUsersTab onShowScans={onShowScans} /></QueryClientProvider>);
    // Both mask to m***@gmail.com; the id tells them apart.
    expect(await screen.findAllByText("m***@gmail.com")).toHaveLength(2);
    expect(screen.getByRole("columnheader", { name: "ID" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show scans for user #8" }));
    expect(onShowScans).toHaveBeenCalledWith(8);
  });
});
