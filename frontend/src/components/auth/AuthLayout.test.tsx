import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MODE_KEY, ModeProvider } from "../../contexts/ModeContext";
import { mockDevice } from "../../test/device";
import { AuthLayout } from "./AuthLayout";

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("AuthLayout", () => {
  it("follows the device and has the site-wide Day/Night switch", async () => {
    mockDevice(true);
    render(<ModeProvider><AuthLayout><p>form</p></AuthLayout></ModeProvider>);
    expect(screen.getByText("form")).toBeInTheDocument();
    expect(document.documentElement.dataset.mode).toBe("night");

    const toggle = screen.getByRole("group", { name: "Day or night" });
    await userEvent.click(within(toggle).getByRole("button", { name: "Day" }));
    expect(document.documentElement.dataset.mode).toBe("day");
    expect(localStorage.getItem(MODE_KEY)).toBe("day");
  });
});
