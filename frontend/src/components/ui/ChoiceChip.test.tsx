import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChoiceChip } from "./ChoiceChip";

describe("ChoiceChip", () => {
  it("is a toggle button that says whether it's picked", async () => {
    const onClick = vi.fn();
    render(<><ChoiceChip selected onClick={onClick}>Open now</ChoiceChip><ChoiceChip selected={false}>All</ChoiceChip></>);
    expect(screen.getByRole("button", { name: "Open now" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(screen.getByRole("button", { name: "Open now" }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});
