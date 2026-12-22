import { useState } from "react";
import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SitePreferencesFields } from "./SitePreferencesFields";
import type { SitePreferences } from "../../types";

let latest: SitePreferences;
function Host({ initial = {} }: { initial?: SitePreferences }) {
  const [value, setValue] = useState(initial);
  latest = value;
  return <SitePreferencesFields value={value} onChange={setValue} />;
}

const likes = () => screen.getByRole("group", { name: "What would you like at the site?" });
const musts = () => screen.getByRole("group", { name: "Which of these are must-haves? (optional)" });
const chip = (group: HTMLElement, name: string) => within(group).getByRole("button", { name });

describe("SitePreferencesFields", () => {
  it("offers every preference and no must-haves until something is picked", () => {
    render(<Host />);
    expect(within(likes()).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Shade", "Water nearby", "Level driveway", "Drive-in parking", "Pets allowed", "Electric hookup",
    ]);
    expect(screen.queryByRole("group", { name: "Which of these are must-haves? (optional)" })).toBeNull();
  });

  it("saves a pick as nice, and offers only the picks as must-haves", async () => {
    render(<Host />);
    await userEvent.click(chip(likes(), "Water nearby"));
    await userEvent.click(chip(likes(), "Shade"));
    expect(latest).toEqual({ water: "nice", shade: "nice" });
    expect(within(musts()).getAllByRole("button").map((b) => b.textContent)).toEqual(["Shade", "Water nearby"]);
    expect(screen.getByText(/still sent, just listed last/i)).toBeInTheDocument();
  });

  it("turns a pick into a must-have and back", async () => {
    render(<Host initial={{ pets: "nice" }} />);
    await userEvent.click(chip(musts(), "Pets allowed"));
    expect(latest).toEqual({ pets: "must" });
    expect(chip(musts(), "Pets allowed")).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(chip(musts(), "Pets allowed"));
    expect(latest).toEqual({ pets: "nice" });
  });

  it("unpicking a must-have drops it altogether", async () => {
    render(<Host initial={{ pets: "must", shade: "nice" }} />);
    await userEvent.click(chip(likes(), "Pets allowed"));
    expect(latest).toEqual({ shade: "nice" });
  });
});
