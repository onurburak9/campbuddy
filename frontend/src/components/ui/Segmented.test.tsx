import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Segmented } from "./Segmented";
import { SunIcon } from "./icons";

const options = [
  { value: "system", label: "Match my device" },
  { value: "day", label: "Day" },
  { value: "night", label: "Night" },
] as const;

describe("Segmented", () => {
  it("is a named group of toggle buttons with the chosen one pressed", () => {
    render(<Segmented label="Mode" options={[...options]} value="day" onChange={vi.fn()} />);
    const group = screen.getByRole("group", { name: "Mode" });
    expect(group).toHaveClass("rounded-full", "bg-chip", "border-chipline");
    expect(screen.getByRole("button", { name: "Day" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Night" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Day" })).toHaveClass("rounded-full", "bg-on-bg", "text-on-fg");
    expect(screen.getByRole("button", { name: "Night" })).not.toHaveClass("bg-on-bg");
  });

  it("calls onChange with the picked value", async () => {
    const onChange = vi.fn();
    render(<Segmented label="Mode" options={[...options]} value="day" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Match my device" }));
    expect(onChange).toHaveBeenCalledWith("system");
  });

  it("can show only icons on phones while keeping the label for screen readers", () => {
    render(
      <Segmented label="Day or night" options={[{ value: "day", label: "Day", icon: SunIcon }]} value="day" onChange={vi.fn()} iconsOnPhone />
    );
    expect(screen.getByText("Day")).toHaveClass("sr-only", "md:not-sr-only");
    expect(screen.getByRole("button", { name: "Day" })).toBeInTheDocument();
  });

  it("keeps labels visible without iconsOnPhone", () => {
    render(<Segmented label="Mode" options={[...options]} value="day" onChange={vi.fn()} />);
    expect(screen.getByText("Day")).not.toHaveClass("sr-only");
  });
});
