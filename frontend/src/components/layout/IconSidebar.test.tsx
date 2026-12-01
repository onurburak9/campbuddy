import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const setSetting = vi.fn();
const mockMode = vi.fn((): "day" | "night" => "day");
const logout = vi.fn().mockResolvedValue(undefined);
const navigate = vi.fn();
const mockUser = vi.fn((): { email: string; is_admin?: boolean } => ({ email: "a@b.c" }));
vi.mock("../../contexts/ModeContext", () => ({ useMode: () => ({ mode: mockMode(), setSetting }) }));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ logout, user: mockUser() }) }));
vi.mock("react-router-dom", async (orig) => ({
  ...(await orig<typeof import("react-router-dom")>()),
  useNavigate: () => navigate,
}));

import { IconSidebar } from "./IconSidebar";

afterEach(() => {
  mockUser.mockReturnValue({ email: "a@b.c" });
  mockMode.mockReturnValue("day");
  setSetting.mockClear();
});

describe("IconSidebar", () => {
  it("switches the site to night from the menu bar's moon button", async () => {
    render(<MemoryRouter><IconSidebar onOpenScans={vi.fn()} /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: "Switch to night" }));
    expect(setSetting).toHaveBeenCalledOnce();
    expect(setSetting).toHaveBeenCalledWith("night");
  });

  it("switches the site to day when it's night", async () => {
    mockMode.mockReturnValue("night");
    render(<MemoryRouter><IconSidebar onOpenScans={vi.fn()} /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: "Switch to day" }));
    expect(setSetting).toHaveBeenCalledOnce();
    expect(setSetting).toHaveBeenCalledWith("day");
  });

  it("has the tent at the top going to the scan list, out of the way of keyboards and screen readers", () => {
    const { container } = render(<MemoryRouter><IconSidebar onOpenScans={vi.fn()} /></MemoryRouter>);
    const tent = container.querySelector('a[aria-hidden="true"]') as HTMLAnchorElement;
    expect(tent).toHaveAttribute("href", "/dashboard");
    expect(tent).toHaveAttribute("tabindex", "-1");
    // Screen readers get one link to the scan list: Scans.
    expect(screen.getAllByRole("link").filter((a) => a.getAttribute("href") === "/dashboard")).toHaveLength(1);
  });

  it("keeps only Log out in the account menu", async () => {
    render(<MemoryRouter><IconSidebar onOpenScans={vi.fn()} /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /account menu/i }));
    expect(screen.getAllByRole("menuitem").map((m) => m.textContent)).toEqual(["Log out"]);
  });

  it("logs out from the account menu", async () => {
    render(<MemoryRouter><IconSidebar onOpenScans={vi.fn()} /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /account menu/i }));
    await userEvent.click(screen.getByRole("menuitem", { name: /log out/i }));
    expect(logout).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/login", { replace: true }));
  });

  it("closes on backdrop click when open", async () => {
    const onClose = vi.fn();
    render(<MemoryRouter><IconSidebar onOpenScans={vi.fn()} open onClose={onClose} /></MemoryRouter>);
    await userEvent.click(screen.getByTestId("sidebar-backdrop"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes on Escape when open", async () => {
    const onClose = vi.fn();
    render(<MemoryRouter><IconSidebar onOpenScans={vi.fn()} open onClose={onClose} /></MemoryRouter>);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes when a nav item is selected", async () => {
    const onClose = vi.fn();
    render(<MemoryRouter><IconSidebar onOpenScans={vi.fn()} open onClose={onClose} /></MemoryRouter>);
    await userEvent.click(screen.getByRole("link", { name: /settings/i }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("moves focus into the drawer when it opens", () => {
    const { rerender } = render(
      <MemoryRouter>
        <button>Trigger</button>
        <IconSidebar onOpenScans={vi.fn()} open={false} onClose={vi.fn()} />
      </MemoryRouter>
    );
    rerender(
      <MemoryRouter>
        <button>Trigger</button>
        <IconSidebar onOpenScans={vi.fn()} open onClose={vi.fn()} />
      </MemoryRouter>
    );
    expect(document.activeElement).toBe(screen.getByRole("link", { name: /scans/i }));
  });

  it("restores focus to the previously-focused trigger when it closes", () => {
    const { rerender } = render(
      <MemoryRouter>
        <button>Trigger</button>
        <IconSidebar onOpenScans={vi.fn()} open={false} onClose={vi.fn()} />
      </MemoryRouter>
    );
    const trigger = screen.getByRole("button", { name: "Trigger" });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    rerender(
      <MemoryRouter>
        <button>Trigger</button>
        <IconSidebar onOpenScans={vi.fn()} open onClose={vi.fn()} />
      </MemoryRouter>
    );
    expect(document.activeElement).not.toBe(trigger);

    rerender(
      <MemoryRouter>
        <button>Trigger</button>
        <IconSidebar onOpenScans={vi.fn()} open={false} onClose={vi.fn()} />
      </MemoryRouter>
    );
    expect(document.activeElement).toBe(trigger);
  });

  it("traps Tab within the drawer while open, wrapping at both ends", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><IconSidebar onOpenScans={vi.fn()} open onClose={vi.fn()} /></MemoryRouter>);

    const scansLink = screen.getByRole("link", { name: /scans/i });
    const accountMenuButton = screen.getByRole("button", { name: /account menu/i });

    expect(document.activeElement).toBe(scansLink);

    await user.tab({ shift: true });
    expect(document.activeElement).toBe(accountMenuButton);

    await user.tab();
    expect(document.activeElement).toBe(scansLink);
  });

  it("shows the admin link when the user is an admin", () => {
    mockUser.mockReturnValue({ email: "a@b.c", is_admin: true });
    render(<MemoryRouter><IconSidebar onOpenScans={vi.fn()} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /admin/i })).toBeInTheDocument();
  });

  it("hides the admin link when the user is not an admin", () => {
    render(<MemoryRouter><IconSidebar onOpenScans={vi.fn()} /></MemoryRouter>);
    expect(screen.queryByRole("link", { name: /admin/i })).not.toBeInTheDocument();
  });

  it("includes a feedback trigger above the account avatar", async () => {
    render(<MemoryRouter><IconSidebar onOpenScans={vi.fn()} /></MemoryRouter>);
    await userEvent.click(screen.getByRole("button", { name: /send feedback/i }));
    expect(screen.getByRole("heading", { name: /send feedback/i })).toBeInTheDocument();
  });
});
