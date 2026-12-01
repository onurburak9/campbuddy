import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../../api/client";

const login = vi.fn();
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ login }) }));

import { LoginForm } from "./LoginForm";

function Where() {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <div data-testid="where">{pathname + search + hash}</div>
      <button onClick={() => navigate(-1)}>history-back</button>
    </>
  );
}

/** Renders /login (after `/` in history) with the given router state, plus a probe on every other path. */
function renderLogin(state?: unknown, search = "") {
  return render(
    <MemoryRouter initialEntries={["/", { pathname: "/login", search, state }]} initialIndex={1}>
      <Routes>
        <Route path="/login" element={<LoginForm />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function signIn() {
  await userEvent.type(screen.getByLabelText(/email/i), "a@b.c");
  await userEvent.type(screen.getByLabelText(/password/i), "pw");
  await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
}

describe("LoginForm", () => {
  it("logs in and opens the dashboard with no saved destination", async () => {
    login.mockResolvedValueOnce(undefined);
    renderLogin();
    await signIn();
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/dashboard$/));
  });

  it("returns to the page the visitor was headed to", async () => {
    login.mockResolvedValueOnce(undefined);
    renderLogin({ from: "/scans/22/results" });
    await signIn();
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/scans/22/results"));
  });

  it("returns to the ?from page after a session-expiry bounce", async () => {
    login.mockResolvedValueOnce(undefined);
    renderLogin(undefined, "?from=%2Fscans%2F22%2Fruns");
    await signIn();
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/scans/22/runs"));
  });

  it("ignores an off-site ?from and opens the dashboard", async () => {
    login.mockResolvedValueOnce(undefined);
    renderLogin(undefined, "?from=%2F%2Fevil.com");
    await signIn();
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/dashboard$/));
  });

  it("replaces the login entry, so back doesn't return to the login form", async () => {
    login.mockResolvedValueOnce(undefined);
    renderLogin({ from: "/settings" });
    await signIn();
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/settings"));
    await userEvent.click(screen.getByRole("button", { name: "history-back" }));
    expect(screen.getByTestId("where")).toHaveTextContent(/^\/$/);
  });

  it.each(["//evil.com", "https://evil.com/scans/1", "/\\evil.com"])(
    "ignores an off-site destination %s and opens the dashboard",
    async (from) => {
      login.mockResolvedValueOnce(undefined);
      renderLogin({ from });
      await signIn();
      await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(/^\/dashboard$/));
    },
  );

  it("shows an error on 401", async () => {
    login.mockRejectedValueOnce(new ApiError(401, "Invalid credentials"));
    renderLogin();
    await userEvent.type(screen.getByLabelText(/email/i), "a@b.c");
    await userEvent.type(screen.getByLabelText(/password/i), "bad");
    await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() =>
      expect(screen.getByText(/invalid email or password/i)).toBeInTheDocument()
    );
  });
});
