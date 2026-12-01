import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { ScanListItem } from "./ScanListItem";
import type { Scan } from "../../types";

const scan: Scan = {
  id: 7, user_id: 1, provider: "RecreationDotGov", name: "October trip", status: "active",
  polling_interval: 1800, rec_area_ids: [2991], campground_ids: null, campsite_ids: null,
  search_windows: [{ start_date: "2026-10-01", end_date: "2026-11-01", expired: false }],
  nights: 2, days_of_week: null, weekends_only: true, equipment_types: null, notify_via_email: true,
  notify_via_telegram: false, notify_on_new_only: true, auto_book: false, created_at: "2026-09-20T00:00:00Z", last_run_at: null,
};

describe("ScanListItem", () => {
  it("summarises the stay rather than showing the raw range bound", () => {
    render(<ScanListItem scan={scan} selected={false} onClick={vi.fn()} />);

    const item = screen.getByRole("button");
    expect(item).toHaveTextContent("2 nights");
    expect(item).toHaveTextContent("weekends");
    expect(item).toHaveTextContent("Oct 31");
    // Nov 1 is the exclusive bound, never a night the user could book.
    expect(item).not.toHaveTextContent("Nov");
  });

  it("shows a check-out date when the window is exactly the stay", () => {
    const weekend: Scan = {
      ...scan,
      search_windows: [{ start_date: "2026-09-25", end_date: "2026-09-27", expired: false }],
      weekends_only: false,
    };
    render(<ScanListItem scan={weekend} selected={false} onClick={vi.fn()} />);

    expect(screen.getByRole("button")).toHaveTextContent("Sep 27");
  });

  it("renders nothing for the dates when no window is set", () => {
    const noWindows: Scan = { ...scan, search_windows: [] };
    render(<ScanListItem scan={noWindows} selected={false} onClick={vi.fn()} />);

    expect(screen.getByRole("button")).toHaveTextContent("October trip");
    expect(screen.getByRole("button")).not.toHaveTextContent("night");
  });

  it("says when a scan isn't watching, next to its faint dot", () => {
    render(<ScanListItem scan={{ ...scan, status: "paused" }} selected={false} onClick={vi.fn()} />);
    expect(screen.getByRole("button")).toHaveTextContent(/· paused$/);
  });

  it("says nothing extra for a scan that's watching and hasn't run yet", () => {
    render(<ScanListItem scan={scan} selected={false} onClick={vi.fn()} />);
    expect(screen.getByRole("button")).not.toHaveTextContent(/paused|completed|checked/);
  });

  describe("when it last checked", () => {
    afterEach(() => vi.useRealTimers());

    it("says how long ago a watching scan last checked", () => {
      vi.useFakeTimers().setSystemTime(new Date("2026-11-30T12:00:00Z"));
      render(<ScanListItem scan={{ ...scan, last_run_at: "2026-11-30T11:57:00Z" }} selected={false} onClick={vi.fn()} />);
      expect(screen.getByRole("button")).toHaveTextContent(/· checked 3 min ago$/);
    });

    it("keeps counting while the list sits open", () => {
      vi.useFakeTimers().setSystemTime(new Date("2026-11-30T12:00:00Z"));
      render(<ScanListItem scan={{ ...scan, last_run_at: "2026-11-30T11:57:00Z" }} selected={false} onClick={vi.fn()} />);
      act(() => { vi.advanceTimersByTime(2 * 60_000); });
      expect(screen.getByRole("button")).toHaveTextContent("checked 5 min ago");
    });

    it("leaves it out for a paused scan, which says paused instead", () => {
      vi.useFakeTimers().setSystemTime(new Date("2026-11-30T12:00:00Z"));
      render(
        <ScanListItem scan={{ ...scan, status: "paused", last_run_at: "2026-11-30T11:57:00Z" }} selected={false} onClick={vi.fn()} />
      );
      expect(screen.getByRole("button")).toHaveTextContent(/· paused$/);
      expect(screen.getByRole("button")).not.toHaveTextContent("checked");
    });
  });

  it("marks the open scan", () => {
    render(<ScanListItem scan={scan} selected onClick={vi.fn()} />);
    expect(screen.getByRole("button")).toHaveAttribute("aria-current", "page");
  });
});
