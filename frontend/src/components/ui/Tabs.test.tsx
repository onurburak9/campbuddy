import { describe, it, expect, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Tabs } from "./Tabs";

const tabs = [
  { id: "a", label: "Alpha" },
  { id: "b", label: "Beta" },
  { id: "c", label: "Gamma" },
];

function Controlled() {
  const [active, setActive] = useState("a");
  return <Tabs tabs={tabs} active={active} onChange={setActive} label="Sections" />;
}

describe("Tabs", () => {
  it("makes the tablist horizontally scrollable and tabs non-wrapping", () => {
    render(<Tabs tabs={tabs} active="a" onChange={vi.fn()} />);
    expect(screen.getByRole("tablist").className).toContain("overflow-x-auto");
    expect(screen.getByRole("tab", { name: "Alpha" }).className).toContain("whitespace-nowrap");
    expect(screen.getByRole("tab", { name: "Alpha" }).className).toContain("shrink-0");
  });

  it("is a pill segment with the active tab raised", () => {
    render(<Tabs tabs={tabs} active="a" onChange={vi.fn()} label="Sections" />);
    expect(screen.getByRole("tablist", { name: "Sections" })).toHaveClass("rounded-full", "bg-muted-bg");
    expect(screen.getByRole("tab", { name: "Alpha" })).toHaveClass("rounded-full", "bg-surface", "text-ink");
    expect(screen.getByRole("tab", { name: "Beta" })).toHaveClass("rounded-full", "text-soft");
  });

  it("marks the active tab selected and keeps only it in the Tab order", () => {
    render(<Tabs tabs={tabs} active="b" onChange={vi.fn()} />);
    expect(screen.getByRole("tab", { name: "Beta" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Beta" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: "Alpha" })).toHaveAttribute("tabindex", "-1");
  });

  it("selects a tab on click", async () => {
    const onChange = vi.fn();
    render(<Tabs tabs={tabs} active="a" onChange={onChange} />);
    await userEvent.click(screen.getByRole("tab", { name: "Gamma" }));
    expect(onChange).toHaveBeenCalledWith("c");
  });

  it("moves with the arrow keys, wrapping at the ends, and Home/End", async () => {
    render(<Controlled />);
    await userEvent.tab();
    expect(screen.getByRole("tab", { name: "Alpha" })).toHaveFocus();

    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Beta" })).toHaveFocus();
    expect(screen.getByRole("tab", { name: "Beta" })).toHaveAttribute("aria-selected", "true");

    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "Gamma" })).toHaveFocus();

    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: "Alpha" })).toHaveFocus();
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Gamma" })).toHaveAttribute("aria-selected", "true");
  });
});
