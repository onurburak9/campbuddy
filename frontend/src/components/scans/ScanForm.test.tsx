import type { ReactNode } from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { NotificationsFields, ProviderSitesFields } from "./ScanForm";
import { PROVIDERS } from "../../types";
import type { ScanFormState } from "./useScanFormState";

vi.mock("../../api/search", () => ({
  search: {
    recreationAreas: vi.fn().mockResolvedValue([]),
    resolveRecreationAreas: vi.fn().mockResolvedValue([{ id: 2991, name: "Yosemite National Park" }]),
    campgrounds: vi.fn().mockResolvedValue([]),
    resolveCampgrounds: vi.fn().mockResolvedValue([]),
    campsites: vi.fn().mockResolvedValue([]),
    resolveCampsites: vi.fn().mockResolvedValue([]),
  },
}));

function wrapWithQueryClient(children: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

function makeState(pollingInterval: number): ScanFormState {
  return {
    name: "",
    provider: "RecreationDotGov",
    recAreaIds: [],
    campgroundIds: [],
    campsiteIds: [],
    windows: [],
    nights: 1,
    daysOfWeek: [],
    weekendsOnly: false,
    equipmentTypes: [],
    pollingInterval,
    notifyEmail: true,
    notifyTelegram: false,
    notifyNewOnly: true, autoBook: false,
  };
}

const noop = () => {};

describe("NotificationsFields — polling interval options", () => {
  it("shows the seven curated options when pollingInterval is 300 (default)", () => {
    render(
      <NotificationsFields state={makeState(300)} set={noop as any} telegramAvailable={true} />,
    );

    expect(screen.getByRole("option", { name: "5 min" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "15 min" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "30 min" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "45 min" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "1 hour" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "2 hours" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "6 hours" })).toBeInTheDocument();

    // Intervals not in the curated list should NOT be present
    expect(screen.queryByRole("option", { name: "1 min" })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "10 min" })).not.toBeInTheDocument();
  });

  it("prepends a legacy option when pollingInterval is not in the curated list (e.g. 600s → '10 min')", () => {
    render(
      <NotificationsFields state={makeState(600)} set={noop as any} telegramAvailable={true} />,
    );

    // Legacy value is present as an extra option
    expect(screen.getByRole("option", { name: "10 min" })).toBeInTheDocument();

    // Curated options are still all present
    expect(screen.getByRole("option", { name: "5 min" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "15 min" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "30 min" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "45 min" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "1 hour" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "2 hours" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "6 hours" })).toBeInTheDocument();
  });
});

describe("ProviderSitesFields — id resolution", () => {
  it("resolves a fallback 'ID {n}' label to the real name on mount", async () => {
    const state = makeState(300);
    state.recAreaIds = [{ id: 2991, name: "ID 2991" }];
    render(wrapWithQueryClient(<ProviderSitesFields state={state} set={() => {}} />));
    expect(screen.getByText("ID 2991")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Yosemite National Park")).toBeInTheDocument());
  });
});
describe("ProviderSitesFields — curated place suggestions", () => {
  it("selecting a curated suggestion chip adds it to recAreaIds", async () => {
    const set = vi.fn();
    render(wrapWithQueryClient(<ProviderSitesFields state={makeState(300)} set={set} />));
    await userEvent.click(screen.getByRole("textbox", { name: /recreation areas/i }));
    await waitFor(() => expect(screen.getByText("Yosemite National Park")).toBeInTheDocument());
    await userEvent.click(screen.getByText("Yosemite National Park"));
    expect(set).toHaveBeenCalledWith("recAreaIds", [{ id: 2991, name: "Yosemite National Park" }]);
  });
});

describe("ProviderSitesFields — provider selection", () => {
  it("only enables RecreationDotGov; every other provider option is disabled", () => {
    render(wrapWithQueryClient(<ProviderSitesFields state={makeState(300)} set={() => {}} />));
    for (const provider of PROVIDERS) {
      const option = screen.getByRole("option", { name: provider }) as HTMLOptionElement;
      expect(option.disabled).toBe(provider !== "RecreationDotGov");
    }
  });
});

describe("NotificationsFields — auto-hold toggle", () => {
  it("is hidden from non-admins", () => {
    render(
      <NotificationsFields state={makeState(300)} set={noop as any} telegramAvailable={true}
        isAdmin={false} hasRecgovCredentials={true} />,
    );
    expect(screen.queryByRole("switch", { name: /auto-hold in cart/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /what is auto-hold/i })).not.toBeInTheDocument();
  });

  it("is hidden when isAdmin is omitted", () => {
    render(<NotificationsFields state={makeState(300)} set={noop as any} telegramAvailable={true} />);
    expect(screen.queryByRole("switch", { name: /auto-hold in cart/i })).not.toBeInTheDocument();
  });

  it("shows an enabled toggle to admins with a saved Recreation.gov login and sets autoBook", async () => {
    const set = vi.fn();
    render(
      <NotificationsFields state={makeState(300)} set={set} telegramAvailable={true}
        isAdmin={true} hasRecgovCredentials={true} />,
    );
    const toggle = screen.getByRole("switch", { name: /auto-hold in cart/i });
    expect(toggle).toBeEnabled();
    expect(screen.queryByRole("link", { name: /settings/i })).not.toBeInTheDocument();
    await userEvent.click(toggle);
    expect(set).toHaveBeenCalledWith("autoBook", true);
  });

  it("reveals the explanation from the info button, including the from-now-on caveat", async () => {
    render(
      <NotificationsFields state={makeState(300)} set={noop as any} telegramAvailable={true}
        isAdmin={true} hasRecgovCredentials={true} />,
    );
    const info = screen.getByRole("button", { name: /what is auto-hold/i });
    expect(info).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(/holds it for 15 minutes/i)).not.toBeInTheDocument();
    await userEvent.click(info);
    expect(info).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/holds it for 15 minutes/i)).toBeInTheDocument();
    expect(screen.getByText(/applies to sites found from now on/i)).toBeInTheDocument();
  });

  it("disables the toggle and links to Settings when no Recreation.gov login is saved", () => {
    render(
      <MemoryRouter>
        <NotificationsFields state={makeState(300)} set={noop as any} telegramAvailable={true}
          isAdmin={true} hasRecgovCredentials={false} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("switch", { name: /auto-hold in cart/i })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
  });
});
