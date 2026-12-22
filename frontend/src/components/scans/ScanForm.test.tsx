import { useState, type ReactNode } from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { NotificationsFields, ProviderSitesFields } from "./ScanForm";
import { search } from "../../api/search";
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
    coverage: vi.fn().mockResolvedValue([]),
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
    sitePreferences: {},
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

// Coverage shapes mirror GET /search/recreation-areas/coverage, trimmed.
const YOSEMITE_COVERAGE = {
  rec_area_id: 2991,
  covered: [{ id: 232447, name: "Upper Pines" }, { id: 232450, name: "Lower Pines" }, { id: 232446, name: "Wawona" }],
  not_monitored: [],
};
const STANISLAUS_COVERAGE = {
  rec_area_id: 1076,
  covered: [{ id: 232254, name: "Pinecrest" }, { id: 118995, name: "Pinecrest Day Use Area" }],
  not_monitored: [{ id: 245558, name: "Dardanelle Campground", reason: "not_reservable" as const }],
};
const YOSEMITE = { id: 2991, name: "Yosemite National Park" };
const STANISLAUS = { id: 1076, name: "Stanislaus National Forest" };

describe("ProviderSitesFields — coverage summary", () => {
  it("shows a collapsed 'Covers N' line that expands into linked names", async () => {
    vi.mocked(search.coverage).mockResolvedValue([STANISLAUS_COVERAGE]);
    const state = makeState(300);
    state.recAreaIds = [STANISLAUS];
    render(wrapWithQueryClient(<ProviderSitesFields state={state} set={() => {}} />));

    const covered = await screen.findByTestId("area-covered");
    expect(covered).toHaveTextContent("Covers 2 reservable campgrounds");
    expect(screen.queryByRole("link", { name: "Pinecrest" })).not.toBeInTheDocument();

    await userEvent.click(within(covered).getByRole("button", { name: /show list/i }));
    expect(screen.getByRole("link", { name: "Pinecrest" })).toHaveAttribute(
      "href", "https://www.recreation.gov/camping/campgrounds/232254",
    );
    expect(within(covered).getByText("day use")).toBeInTheDocument();
    expect(within(covered).getByRole("button", { name: /hide list/i })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("coverage-total")).toHaveTextContent("This scan polls2 campgrounds");
  });

  it("lists campgrounds that aren't monitored, collapsed and unlinked", async () => {
    vi.mocked(search.coverage).mockResolvedValue([STANISLAUS_COVERAGE]);
    const state = makeState(300);
    state.recAreaIds = [STANISLAUS];
    render(wrapWithQueryClient(<ProviderSitesFields state={state} set={() => {}} />));

    const row = await screen.findByTestId("area-not-monitored");
    expect(row).toHaveTextContent("1 not monitored: first-come-first-served or not bookable online");
    await userEvent.click(within(row).getByRole("button", { name: /show list/i }));
    expect(within(row).getByText("Dardanelle Campground")).toBeInTheDocument();
    expect(within(row).queryByRole("link")).not.toBeInTheDocument();
  });

  it("two areas + a campground from one: narrows that area and warns the other is skipped", async () => {
    vi.mocked(search.coverage).mockResolvedValue([YOSEMITE_COVERAGE, STANISLAUS_COVERAGE]);
    const state = makeState(300);
    state.recAreaIds = [YOSEMITE, STANISLAUS];
    state.campgroundIds = [{ id: 232447, name: "Upper Pines" }];
    render(wrapWithQueryClient(<ProviderSitesFields state={state} set={() => {}} />));

    expect(await screen.findByTestId("area-narrowed")).toHaveTextContent("Narrowed to Upper Pines");
    expect(screen.getByTestId("area-skipped")).toHaveTextContent(
      "Not scanned. None of your picked campgrounds or campsites are in Stanislaus National Forest.",
    );
    expect(screen.getByText("The most specific level you pick is what gets scanned.")).toBeInTheDocument();
    expect(screen.getByTestId("coverage-total")).toHaveTextContent("1 campground");
  });

  it("two campgrounds + a campsite in one: warns the other campground is skipped", async () => {
    vi.mocked(search.coverage).mockResolvedValue([YOSEMITE_COVERAGE]);
    const state = makeState(300);
    state.recAreaIds = [YOSEMITE];
    state.campgroundIds = [{ id: 232447, name: "Upper Pines" }, { id: 232450, name: "Lower Pines" }];
    state.campsiteIds = [{ id: 88, name: "031", campground_id: 232447 } as unknown as ScanFormState["campsiteIds"][number]];
    render(wrapWithQueryClient(<ProviderSitesFields state={state} set={() => {}} />));

    expect(await screen.findByTestId("campgrounds-skipped")).toHaveTextContent("Not scanned: Lower Pines.");
    expect(await screen.findByTestId("area-narrowed")).toHaveTextContent("Narrowed to 1 campsite below");
    expect(screen.getByTestId("coverage-total")).toHaveTextContent("1 campsite");
  });

  it("shows a neutral line, never a warning, when coverage can't load", async () => {
    vi.mocked(search.coverage).mockRejectedValue(new Error("502"));
    const state = makeState(300);
    state.recAreaIds = [STANISLAUS];
    state.campgroundIds = [{ id: 232447, name: "Upper Pines" }];
    render(wrapWithQueryClient(<ProviderSitesFields state={state} set={() => {}} />));

    expect(await screen.findByText("Couldn't load campground coverage right now.")).toBeInTheDocument();
    expect(screen.queryByTestId("area-skipped")).not.toBeInTheDocument();
  });

  it("shows nothing for an area the coverage response doesn't include", async () => {
    vi.mocked(search.coverage).mockResolvedValue([]);
    const state = makeState(300);
    state.recAreaIds = [STANISLAUS];
    state.campgroundIds = [{ id: 232447, name: "Upper Pines" }];
    render(wrapWithQueryClient(<ProviderSitesFields state={state} set={() => {}} />));

    await waitFor(() => expect(search.coverage).toHaveBeenCalledWith([1076]));
    expect(screen.queryByTestId("area-skipped")).not.toBeInTheDocument();
    expect(screen.queryByTestId("area-covered")).not.toBeInTheDocument();
  });
});

describe("ProviderSitesFields — picking a campsite through search", () => {
  function Stateful({ initial }: { initial: ScanFormState }) {
    const [state, setState] = useState(initial);
    return (
      <ProviderSitesFields
        state={state}
        set={(key, value) => setState((prev) => ({ ...prev, [key]: value }))}
      />
    );
  }

  it("keeps the campsite's campground, so the other campground is flagged", async () => {
    vi.mocked(search.coverage).mockResolvedValue([YOSEMITE_COVERAGE]);
    vi.mocked(search.campsites).mockResolvedValue([{ id: 88, name: "031", loop: "Upper Pines", campground_id: 232447 }]);
    const state = makeState(300);
    state.recAreaIds = [YOSEMITE];
    state.campgroundIds = [{ id: 232447, name: "Upper Pines" }, { id: 232450, name: "Lower Pines" }];
    render(wrapWithQueryClient(<Stateful initial={state} />));

    await userEvent.type(screen.getByRole("textbox", { name: /campsites/i }), "03");
    await userEvent.click(await screen.findByRole("button", { name: "031" }, { timeout: 2000 }));

    expect(await screen.findByTestId("campgrounds-skipped")).toHaveTextContent("Not scanned: Lower Pines.");
    expect(screen.getByTestId("coverage-total")).toHaveTextContent("1 campsite");
  });
});
