import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge, type BadgeTone } from "./Badge";

describe("Badge", () => {
  it.each<[BadgeTone, string, string]>([
    ["good", "bg-good-bg", "text-good"],
    ["info", "bg-info-bg", "text-info"],
    ["warn", "bg-warn-bg", "text-warn"],
    ["muted", "bg-muted-bg", "text-soft"],
  ])("styles the %s tone from tokens", (tone, bg, text) => {
    render(<Badge tone={tone}>Label</Badge>);
    expect(screen.getByText("Label")).toHaveClass("rounded-full", bg, text);
  });

  it("shows a dot in the text color, hidden from screen readers", () => {
    render(<Badge tone="good">Watching</Badge>);
    const dot = screen.getByTestId("badge-dot");
    expect(dot).toHaveClass("bg-current");
    expect(dot).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Watching")).toHaveTextContent(/^Watching$/);
  });

  it("can leave the dot off for plain labels", () => {
    render(<Badge tone="muted" dot={false}>ID 1074</Badge>);
    expect(screen.queryByTestId("badge-dot")).not.toBeInTheDocument();
  });

  it("pulses the dot only when live, and only if motion is allowed", () => {
    const { rerender } = render(<Badge tone="good">Watching</Badge>);
    expect(screen.getByTestId("badge-dot").className).not.toContain("animate-pulse-ring");
    rerender(<Badge tone="good" live>Watching</Badge>);
    expect(screen.getByTestId("badge-dot")).toHaveClass("motion-safe:animate-pulse-ring");
  });

  it("has a larger size", () => {
    render(<Badge tone="good" size="md">Available</Badge>);
    expect(screen.getByText("Available")).toHaveClass("text-sm");
  });
});
