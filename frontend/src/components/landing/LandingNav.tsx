import { Link } from "react-router-dom";
import { buttonClasses } from "../ui/Button";
import { TentGlyph } from "../ui/icons";
import { DayNightSwitch } from "../mode/ModeSwitches";
import { useVisitor } from "./visitor";

interface LandingNavProps {
  /** Show the site-wide Day/Night switch; off on pages with a fixed look (privacy). */
  toggle?: boolean;
  /** Lie over the hero instead of taking its own row. */
  overlay?: boolean;
}

/**
 * The top bar of every public page. The logo goes to "/", which is the landing
 * page when signed out and the dashboard when signed in (HomeRoute).
 */
export function LandingNav({ toggle = false, overlay = false }: LandingNavProps) {
  const visitor = useVisitor();
  return (
    <header className={overlay ? "absolute inset-x-0 top-0 z-20 font-display" : "relative z-20 font-display"}>
      <nav aria-label="Main" className="flex items-center justify-between gap-4 px-4 py-4 md:px-7 md:py-[18px]">
        <Link to="/" className="flex items-center gap-2 font-display text-[21px] font-extrabold tracking-[-0.02em]">
          <TentGlyph className="h-[22px] w-[22px]" />
          CampBuddy
        </Link>
        <div className="flex items-center gap-4 text-sm md:gap-[18px]">
          {visitor === "signed-out" && (
            <>
              {/* Signed in, "/" is the dashboard, which has no such section. */}
              <a href="/#how-it-works" className="hidden opacity-85 hover:opacity-100 md:inline">How it works</a>
              <Link to="/login" className="opacity-85 hover:opacity-100">Log in</Link>
            </>
          )}
          {visitor === "signed-in" && (
            <Link to="/" className={buttonClasses({ variant: "chip", size: "sm" })}>
              Dashboard
            </Link>
          )}
          {toggle && <DayNightSwitch />}
        </div>
      </nav>
    </header>
  );
}
