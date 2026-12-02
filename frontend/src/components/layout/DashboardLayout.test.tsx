import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: 1, email: "a@b.c", scan_limit: 5, scans_used: 0, has_telegram: true } }),
}));
vi.mock("./IconSidebar", () => ({ IconSidebar: () => <div data-testid="sidebar" /> }));
vi.mock("./ScanListPanel", () => ({
  ScanListPanel: ({ selectedScanId, onSelect, onNewScan }: {
    selectedScanId: number | null; onSelect: (id: number) => void; onNewScan: () => void;
  }) => (
    <div>
      <div data-testid="highlighted">{String(selectedScanId)}</div>
      <button onClick={() => onSelect(7)}>select-scan</button>
      <button onClick={() => onSelect(8)}>select-other-scan</button>
      <button onClick={onNewScan}>list-plus</button>
    </div>
  ),
}));
vi.mock("../scans/ScanDetailPanel", () => ({
  ScanDetailPanel: ({ scanId, onDeleted }: { scanId: number; onDeleted: () => void }) => (
    <div>
      detail-panel-{scanId}
      <button onClick={onDeleted}>delete-scan</button>
    </div>
  ),
}));
vi.mock("../scans/WelcomePanel", () => ({ WelcomePanel: () => <div>welcome-panel</div> }));
vi.mock("../wizard/ScanWizardPanel", () => ({
  ScanWizardPanel: ({ onClose, onCreated }: { onClose: () => void; onCreated: (id: number) => void }) => (
    <div>
      wizard-panel
      <button onClick={onClose}>wizard-cancel</button>
      <button onClick={() => onCreated(99)}>wizard-create</button>
    </div>
  ),
}));

import { DashboardLayout } from "./DashboardLayout";

/** Shows the current URL and steps browser history back, to check push vs. replace. */
function Probe() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <div data-testid="where">{pathname}</div>
      <button onClick={() => navigate(-1)}>history-back</button>
    </>
  );
}

/** Renders the layout with browser history `entries`, the last one current. */
const renderLayout = (entries: string[] = ["/dashboard"]) =>
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <DashboardLayout />
      <Probe />
    </MemoryRouter>,
  );

const where = () => screen.getByTestId("where");
const historyBack = () => userEvent.click(screen.getByRole("button", { name: "history-back" }));

describe("DashboardLayout mobile collapse", () => {
  it("shows the hamburger initially and swaps to back after selecting a scan", async () => {
    renderLayout();
    expect(screen.getByRole("button", { name: /open menu/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /back to scans/i })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "select-scan" }));
    expect(screen.getByRole("button", { name: /back to scans/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /open menu/i })).not.toBeInTheDocument();
  });

  it("returns to the list when back is clicked", async () => {
    renderLayout();
    await userEvent.click(screen.getByRole("button", { name: "select-scan" }));
    await userEvent.click(screen.getByRole("button", { name: /back to scans/i }));
    expect(screen.getByRole("button", { name: /open menu/i })).toBeInTheDocument();
    expect(where()).toHaveTextContent(/^\/dashboard$/);
    expect(screen.getByText("welcome-panel")).toBeInTheDocument();
  });

  it("opens the wizard from the top-bar new-scan button", async () => {
    renderLayout();
    await userEvent.click(screen.getByRole("button", { name: /new scan/i }));
    expect(screen.getByText("wizard-panel")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /back to scans/i })).toBeInTheDocument();
    expect(where()).toHaveTextContent("/scans/new");
  });

  it("shows the back button on a deep-linked scan", () => {
    renderLayout(["/scans/7/results"]);
    expect(screen.getByRole("button", { name: /back to scans/i })).toBeInTheDocument();
  });
});

describe("DashboardLayout URL routing", () => {
  it("shows the welcome panel at /", () => {
    renderLayout(["/dashboard"]);
    expect(screen.getByText("welcome-panel")).toBeInTheDocument();
    expect(screen.getByTestId("highlighted")).toHaveTextContent("null");
  });

  it.each(["/scans/7", "/scans/7/results", "/scans/7/runs", "/scans/7/settings", "/scans/7/bogus"])(
    "opens scan 7 and highlights it in the list at %s",
    (path) => {
      renderLayout([path]);
      expect(screen.getByText("detail-panel-7")).toBeInTheDocument();
      expect(screen.getByTestId("highlighted")).toHaveTextContent("7");
    },
  );

  it("opens the wizard at /scans/new, not a scan named 'new'", () => {
    renderLayout(["/scans/new"]);
    expect(screen.getByText("wizard-panel")).toBeInTheDocument();
    expect(screen.queryByText(/scan not found/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("highlighted")).toHaveTextContent("null");
  });

  it.each(["/scans/abc", "/scans/0", "/scans/-3", "/scans/1.5/results"])(
    "shows the not-found state for the non-numeric id %s",
    (path) => {
      renderLayout([path]);
      expect(screen.getByRole("heading", { name: "This scan wandered off." })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /back to your scans/i })).toHaveAttribute("href", "/dashboard");
      expect(screen.queryByText(/detail-panel/)).not.toBeInTheDocument();
    },
  );

  it("clicking a scan opens /scans/:id and pushes history, so back returns to the list", async () => {
    renderLayout(["/dashboard"]);
    await userEvent.click(screen.getByRole("button", { name: "select-scan" }));
    expect(where()).toHaveTextContent(/^\/scans\/7$/);
    expect(screen.getByText("detail-panel-7")).toBeInTheDocument();

    await historyBack();
    expect(where()).toHaveTextContent(/^\/dashboard$/);
    expect(screen.getByText("welcome-panel")).toBeInTheDocument();
  });

  it("clicking the already-open scan keeps its tab and adds no history", async () => {
    renderLayout(["/dashboard", "/scans/7/results"]);
    await userEvent.click(screen.getByRole("button", { name: "select-scan" }));
    expect(where()).toHaveTextContent("/scans/7/results");
    await historyBack();
    expect(where()).toHaveTextContent(/^\/dashboard$/);
  });

  it("switching to another scan opens it on Overview", async () => {
    renderLayout(["/scans/7/results"]);
    await userEvent.click(screen.getByRole("button", { name: "select-other-scan" }));
    expect(where()).toHaveTextContent(/^\/scans\/8$/);
    expect(screen.getByText("detail-panel-8")).toBeInTheDocument();
  });

  it("the list's + button opens /scans/new and pushes history", async () => {
    renderLayout(["/dashboard"]);
    await userEvent.click(screen.getByRole("button", { name: "list-plus" }));
    expect(where()).toHaveTextContent("/scans/new");
    await historyBack();
    expect(where()).toHaveTextContent(/^\/dashboard$/);
  });

  it("creating a scan opens /scans/{newId}, and back goes to the list, not the wizard", async () => {
    renderLayout(["/dashboard", "/scans/new"]);
    await userEvent.click(screen.getByRole("button", { name: "wizard-create" }));
    expect(where()).toHaveTextContent(/^\/scans\/99$/);
    expect(screen.getByText("detail-panel-99")).toBeInTheDocument();
    await historyBack();
    expect(where()).toHaveTextContent(/^\/dashboard$/);
  });

  it("cancelling the wizard goes back to the list", async () => {
    renderLayout(["/scans/new"]);
    await userEvent.click(screen.getByRole("button", { name: "wizard-cancel" }));
    expect(where()).toHaveTextContent(/^\/dashboard$/);
    expect(screen.getByText("welcome-panel")).toBeInTheDocument();
  });

  it("deleting a scan goes to the list and replaces the entry, so back doesn't return to it", async () => {
    renderLayout(["/settings", "/scans/7"]);
    await userEvent.click(screen.getByRole("button", { name: "delete-scan" }));
    expect(where()).toHaveTextContent(/^\/dashboard$/);
    expect(screen.getByText("welcome-panel")).toBeInTheDocument();
    await historyBack();
    expect(where()).toHaveTextContent("/settings");
  });
});
