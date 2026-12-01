import { describe, it, expect, vi, beforeEach } from "vitest";
import { http, HttpResponse } from "msw";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { server } from "../../test/server";

vi.mock("../../lib/tour");
const mockUser = vi.fn(() => ({ id: 1, email: "a@b.c", scan_limit: 5, scans_used: 0 }));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ user: mockUser() }) }));

import { WelcomePanel } from "./WelcomePanel";
import { startWelcomeTour, hasSeenWelcomeTour } from "../../lib/tour";

const startWelcomeTourMock = vi.mocked(startWelcomeTour);
const hasSeenWelcomeTourMock = vi.mocked(hasSeenWelcomeTour);

function renderPanel(scans: unknown[] = []) {
  server.use(http.get("/api/v1/scans", () => HttpResponse.json(scans)));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Routes>
          <Route path="/dashboard" element={<WelcomePanel />} />
          <Route path="/scans/new" element={<p>wizard</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("WelcomePanel", () => {
  beforeEach(() => {
    startWelcomeTourMock.mockClear();
    hasSeenWelcomeTourMock.mockClear();
    hasSeenWelcomeTourMock.mockReturnValue(true);
    mockUser.mockReturnValue({ id: 1, email: "a@b.c", scan_limit: 5, scans_used: 0 });
  });

  it("auto-starts the tour on mount when it hasn't been seen", () => {
    hasSeenWelcomeTourMock.mockReturnValue(false);
    renderPanel();
    expect(startWelcomeTourMock).toHaveBeenCalledTimes(1);
  });

  it("does not auto-start the tour on mount when it has already been seen", () => {
    renderPanel();
    expect(startWelcomeTourMock).not.toHaveBeenCalled();
  });

  it("replays the tour when 'Take the tour' is clicked, regardless of seen state", async () => {
    renderPanel();
    await userEvent.click(screen.getByRole("button", { name: /take the tour/i }));
    expect(startWelcomeTourMock).toHaveBeenCalledTimes(1);
  });

  it("invites a first scan in the landing page's words, with no emoji", async () => {
    const { container } = renderPanel();
    expect(await screen.findByRole("heading", { name: "Pick your first campground." })).toBeInTheDocument();
    expect(screen.getByText("We'll keep watch and tell you the moment a site opens.")).toBeInTheDocument();
    expect(screen.getByText("Takes about a minute.")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("starts a scan from its one button", async () => {
    renderPanel();
    await userEvent.click(screen.getByRole("button", { name: "Start a scan" }));
    expect(screen.getByText("wizard")).toBeInTheDocument();
  });

  it("asks you to pick a scan once you have some", async () => {
    renderPanel([{ id: 1 }]);
    expect(await screen.findByRole("heading", { name: "Pick a scan to see how it's doing." })).toBeInTheDocument();
  });

  it("can't start a scan at the limit, and says why", () => {
    mockUser.mockReturnValue({ id: 1, email: "a@b.c", scan_limit: 5, scans_used: 5 });
    renderPanel();
    expect(screen.getByRole("button", { name: "Start a scan" })).toBeDisabled();
    expect(screen.getByText("You've reached your scan limit.")).toBeInTheDocument();
  });
});
