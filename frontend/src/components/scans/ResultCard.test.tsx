import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { ResultCard } from "./ResultCard";
import type { ScanResult } from "../../types";

const base: ScanResult = {
  id: 10,
  scan_run_id: 42,
  scan_id: 7,
  campsite_id: "A1",
  facility_id: null,
  facility_name: "Sunset Campground",
  recreation_area_id: null,
  recreation_area: null,
  site_name: "Hawk Hollow",
  campsite_type: "TENT",
  booking_date: "2026-08-01",
  booking_end_date: "2026-08-03",
  booking_url: "https://www.recreation.gov/camping/campsites/A1",
  first_seen_at: "2026-06-01T10:00:00Z",
  last_seen_at: "2026-06-02T10:00:00Z",
  is_available: true,
  cart_added: true,
  notified: true,
};

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }).setSystemTime(new Date("2026-06-02T12:00:00Z")));
afterEach(() => vi.useRealTimers());

const render1 = (overrides: Partial<ScanResult> = {}, showCart = false) =>
  render(<ResultCard result={{ ...base, ...overrides }} showCart={showCart} />);

describe("ResultCard", () => {
  it("names the site, the campground, the dates, the nights and the type", () => {
    render1();
    expect(screen.getByText("Hawk Hollow")).toBeInTheDocument();
    const row = screen.getByTestId("result-row");
    expect(row).toHaveTextContent(/Sunset Campground · Aug 1 – Aug 3 · 2 nights · Tent/);
    expect(screen.getByText("#A1")).toBeInTheDocument();
  });

  it("gives an open site the booking link", () => {
    render1();
    expect(screen.getByText("Open now")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Book on Recreation.gov →" });
    expect(link).toHaveAttribute("href", "https://www.recreation.gov/camping/campsites/A1");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("says when an open site was first seen and that you were notified", () => {
    render1();
    expect(screen.getByTestId("result-row")).toHaveTextContent(/first seen 1 day ago · notified/);
  });

  it("leaves 'notified' out when no alert went out", () => {
    render1({ notified: false });
    expect(screen.getByTestId("result-row")).not.toHaveTextContent(/notified/);
  });

  it("fades a gone site, with how long it was open and no booking link", () => {
    render1({ is_available: false, first_seen_at: "2026-06-01T10:00:00Z", last_seen_at: "2026-06-01T10:18:00Z" });
    expect(screen.getByText("Gone")).toBeInTheDocument();
    expect(screen.getByText("Someone else booked it")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByTestId("result-row")).toHaveTextContent(/open for 18 min · last seen 1 day ago/);
    expect(screen.getByTestId("result-row").className).toContain("opacity-55");
  });

  it("says 'briefly' for a site seen open only once", () => {
    render1({ is_available: false, last_seen_at: base.first_seen_at });
    expect(screen.getByTestId("result-row")).toHaveTextContent(/open for briefly/);
  });

  it("never mentions the cart without auto-hold", () => {
    for (const cart of [{ cart_added: true }, { cart_added: false, cart_error: "disabled" }, { cart_added: false }]) {
      const { container, unmount } = render1(cart);
      expect(container.textContent).not.toMatch(/cart/i);
      unmount();
    }
  });

  describe("for an admin with auto-hold", () => {
    it("shows 'In cart'", () => {
      render1({ cart_added: true }, true);
      expect(screen.getByText("In cart")).toBeInTheDocument();
      expect(screen.queryByText("Not in cart")).toBeNull();
    });

    it("explains why the cart-add failed when a reason was recorded", () => {
      render1({ cart_added: false, cart_error: "Add to Cart is disabled for these dates" }, true);
      expect(screen.getByText("Cart failed")).toBeInTheDocument();
      expect(screen.getByTitle("Add to Cart is disabled for these dates")).toBeInTheDocument();
    });

    it("says 'Not in cart' when it was never attempted", () => {
      render1({ cart_added: false, cart_error: null }, true);
      expect(screen.getByText("Not in cart")).toBeInTheDocument();
      expect(screen.queryByTitle(/disabled/)).toBeNull();
    });
  });
});
