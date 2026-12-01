import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import App from "../../App";

describe("/design route", () => {
  it("is public: it renders without logging in", async () => {
    window.history.pushState({}, "", "/design");
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "A quiet evening at camp." })).toBeInTheDocument();
  });
});
