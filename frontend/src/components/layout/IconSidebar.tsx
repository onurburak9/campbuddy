import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMode } from "../../contexts/ModeContext";
import { useAuth } from "../../contexts/AuthContext";
import { cn } from "../../lib/cn";
import { FeedbackWidget } from "../feedback/FeedbackWidget";
import { DoorIcon, GaugeIcon, MoonIcon, ShieldIcon, SlidersIcon, SunIcon, TentGlyph } from "../ui/icons";
import { DASHBOARD_PATH } from "../../lib/scanRoutes";

const FOCUSABLE_SELECTOR = 'a[href]:not([tabindex="-1"]), button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** A 40px button on the rail. The open one gets a soft fill and an orange edge. */
const railItem =
  "flex h-10 w-10 items-center justify-center rounded-xl transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
const railItemState = (on: boolean) =>
  on
    ? "bg-rail-on text-rail-ink-on shadow-[inset_3px_0_0_var(--rail-mark)]"
    : "text-rail-ink hover:bg-rail-on hover:text-rail-ink-on";
const railIcon = "h-[18px] w-[18px]";

/**
 * The menu bar: a dark rail (forest by day, deep navy at night) that sets
 * navigation apart from the scan list and the page. On phones it's a drawer.
 */
export function IconSidebar({ onOpenScans, open = false, onClose }: {
  onOpenScans?: () => void;
  open?: boolean;
  onClose?: () => void;
}) {
  const { mode, setSetting } = useMode();
  const { logout, user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const navRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const closeMenuTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const openAccountMenu = () => {
    if (closeMenuTimerRef.current) {
      clearTimeout(closeMenuTimerRef.current);
      closeMenuTimerRef.current = null;
    }
    setAccountMenuOpen(true);
  };
  const scheduleCloseAccountMenu = () => {
    closeMenuTimerRef.current = setTimeout(() => setAccountMenuOpen(false), 250);
  };

  useEffect(() => {
    return () => {
      if (closeMenuTimerRef.current) clearTimeout(closeMenuTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open || !onClose) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const focusables = navRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
    focusables?.[0]?.focus();

    return () => {
      previousFocusRef.current?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const focusables = navRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (!focusables || focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setAccountMenuOpen(false); };
    const onClickOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) setAccountMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, [accountMenuOpen]);

  const closeDrawer = () => onClose?.();
  const goHome = () => { onOpenScans?.(); closeDrawer(); };
  const onScans = pathname === DASHBOARD_PATH || pathname.startsWith("/scans/");
  const nextMode = mode === "night" ? "day" : "night";

  return (
    <>
      {open && (
        <div
          data-testid="sidebar-backdrop"
          aria-hidden
          onClick={closeDrawer}
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
        />
      )}
      <nav
        ref={navRef}
        className={cn(
          "flex w-16 flex-col items-center justify-between bg-rail py-3.5 text-rail-ink-on",
          "fixed left-0 top-0 z-50 h-full transition-transform md:static md:z-auto md:h-auto md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex flex-col items-center gap-2">
          {/* A shortcut home for the pointer. Keyboards and screen readers have the Scans link right below. */}
          <Link to={DASHBOARD_PATH} tabIndex={-1} aria-hidden onClick={goHome}
            className="mb-2 flex h-10 w-10 items-center justify-center text-rail-ink-on">
            <TentGlyph className="h-6 w-6" />
          </Link>
          <Link to={DASHBOARD_PATH} onClick={goHome} aria-label="Scans" title="Scans"
            className={cn(railItem, railItemState(onScans))}>
            <GaugeIcon className={railIcon} />
          </Link>
          <Link to="/settings" data-tour="settings-link" onClick={closeDrawer} aria-label="Settings" title="Settings"
            className={cn(railItem, railItemState(pathname === "/settings"))}>
            <SlidersIcon className={railIcon} />
          </Link>
          {user?.is_admin && (
            <Link to="/admin" onClick={closeDrawer} aria-label="Admin" title="Admin"
              className={cn(railItem, railItemState(pathname === "/admin"))}>
              <ShieldIcon className={railIcon} />
            </Link>
          )}
        </div>
        <div className="flex flex-col items-center gap-2">
          <FeedbackWidget className="hidden h-10 w-10 md:flex" />
          {/* Picks the other mode for the whole site, which also stops following the device. */}
          <button
            type="button"
            onClick={() => setSetting(nextMode)}
            aria-label={`Switch to ${nextMode}`}
            title={`Switch to ${nextMode}`}
            className={cn(railItem, railItemState(false))}
          >
            {mode === "night" ? <SunIcon className={railIcon} /> : <MoonIcon className={railIcon} />}
          </button>
          <div
            ref={accountMenuRef}
            className="relative flex flex-col items-center"
            onMouseEnter={openAccountMenu}
            onMouseLeave={scheduleCloseAccountMenu}
          >
            {accountMenuOpen && (
              <div
                role="menu"
                className="absolute bottom-0 left-full z-50 ml-2 w-48 rounded-2xl border border-line bg-surface p-1 text-ink shadow-lg"
              >
                <button
                  role="menuitem"
                  onClick={() => { setAccountMenuOpen(false); logout().then(() => navigate("/login", { replace: true })); }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-raised"
                >
                  <DoorIcon className="h-[18px] w-[18px] text-soft" />
                  Log out
                </button>
              </div>
            )}
            <button
              aria-label={`Account menu for ${user?.email ?? ""}`}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              onClick={openAccountMenu}
              className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-avatar text-sm font-bold text-rail-ink-on focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {user?.email?.[0]?.toUpperCase() ?? "?"}
            </button>
          </div>
        </div>
      </nav>
    </>
  );
}
