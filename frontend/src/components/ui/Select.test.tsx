import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Select } from "./Select";

const options = [
  { value: "1", label: "1 night" },
  { value: "2", label: "2 nights" },
  { value: "3", label: "3 nights", disabled: true },
];

describe("Select", () => {
  it("is named by its label, shows the value and uses the field look", () => {
    render(<Select label="Nights" value="2" onChange={vi.fn()} options={options} />);
    const select = screen.getByRole("combobox", { name: "Nights" });
    expect(select).toHaveValue("2");
    expect(select).toHaveClass("rounded-xl", "bg-raised", "border-line-strong");
  });

  it("calls onChange with the picked value and keeps disabled options unpickable", async () => {
    const onChange = vi.fn();
    render(<Select label="Nights" value="2" onChange={onChange} options={options} />);
    await userEvent.selectOptions(screen.getByRole("combobox"), "1");
    expect(onChange).toHaveBeenCalledWith("1");
    expect(screen.getByRole("option", { name: "3 nights" })).toBeDisabled();
  });

  it("draws its own chevron instead of the browser's arrow, and sizes from className", () => {
    const { container } = render(<Select value="2" onChange={vi.fn()} options={options} className="w-32" />);
    const select = screen.getByRole("combobox");
    expect(select).toHaveClass("appearance-none", "pr-10");
    const wrapper = select.parentElement!;
    expect(wrapper).toHaveClass("relative", "w-32");
    expect(wrapper.querySelector("svg")).toHaveClass("pointer-events-none", "right-3.5");
    expect(container.querySelectorAll("svg")).toHaveLength(1);
  });
});
