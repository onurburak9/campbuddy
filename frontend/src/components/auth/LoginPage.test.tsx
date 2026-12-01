import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, login: vi.fn() }),
}));

import { LoginPage } from "./LoginPage";

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function renderLogin(state?: unknown, search = "") {
  return render(
    <MemoryRouter initialEntries={[{ pathname: "/login", search, state }]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("LoginPage when already signed in", () => {
  it("sends the user on to the saved destination", () => {
    renderLogin({ from: "/scans/22/results" });
    expect(screen.getByTestId("where")).toHaveTextContent("/scans/22/results");
  });

  it("sends the user on to a ?from destination", () => {
    renderLogin(undefined, "?from=%2Fsettings");
    expect(screen.getByTestId("where")).toHaveTextContent("/settings");
  });

  it("opens the dashboard with no saved destination", () => {
    renderLogin();
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/dashboard$/);
  });

  it("opens the dashboard instead of an off-site destination", () => {
    renderLogin({ from: "//evil.com" });
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/dashboard$/);
  });
});
