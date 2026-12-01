import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button, buttonClasses, type ButtonVariant } from "./Button";

describe("Button", () => {
  it("renders children and fires onClick", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("does not fire when disabled", async () => {
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>Save</Button>);
    await userEvent.click(screen.getByRole("button"));
    expect(onClick).not.toHaveBeenCalled();
  });

  it.each<[ButtonVariant, string[]]>([
    ["primary", ["bg-accent", "text-on-accent", "shadow-accent"]],
    ["chip", ["bg-chip", "border-chipline", "text-ink"]],
    ["ghost", ["bg-transparent", "text-soft"]],
    ["danger", ["text-warn", "border-current"]],
  ])("styles the %s variant from tokens, as a pill", (variant, classes) => {
    render(<Button variant={variant}>Go</Button>);
    const button = screen.getByRole("button", { name: "Go" });
    expect(button).toHaveClass("rounded-full", ...classes);
  });

  it("is primary (the campfire button) by default", () => {
    render(<Button>Go</Button>);
    expect(screen.getByRole("button")).toHaveClass("bg-accent");
  });

  it("keeps secondary as another name for chip", () => {
    expect(buttonClasses({ variant: "secondary" })).toBe(buttonClasses({ variant: "chip" }));
  });

  it("has a smaller size", () => {
    render(<Button size="sm">Go</Button>);
    expect(screen.getByRole("button")).toHaveClass("text-[13px]", "py-1.5");
  });

  it("shows a focus ring for keyboard users", () => {
    render(<Button>Go</Button>);
    expect(screen.getByRole("button")).toHaveClass("focus-visible:outline-focus");
  });

  it("gives links the same look through buttonClasses", () => {
    render(<a href="https://www.recreation.gov" className={buttonClasses({ variant: "primary" })}>Book on Recreation.gov</a>);
    expect(screen.getByRole("link", { name: "Book on Recreation.gov" })).toHaveClass("rounded-full", "bg-accent");
  });

  it("adds the caller's classes", () => {
    render(<Button className="w-full">Go</Button>);
    expect(screen.getByRole("button")).toHaveClass("w-full", "rounded-full");
  });
});
