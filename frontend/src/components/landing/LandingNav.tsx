import { Link } from "react-router-dom";
import { buttonClasses } from "../ui/Button";
import { MoonIcon, SunIcon, TentGlyph } from "../ui/icons";
import { Segmented, type SegmentedOption } from "../ui/Segmented";
import { useVisitor } from "./visitor";
import { DASHBOARD_PATH } from "../../lib/scanRoutes";

interface DayNightToggleProps {
  night: boolean;
  onChange: (night: boolean) => void;
}

const DAY_NIGHT: SegmentedOption<"day" | "night">[] = [
  { value: "day", label: "Day", icon: SunIcon },
  { value: "night", label: "Night", icon: MoonIcon },
];

export function DayNightToggle({ night, onChange }: DayNightToggleProps) {
  return (
    <Segmented
      label="Day or night"
      options={DAY_NIGHT}
      value={night ? "night" : "day"}
      onChange={(mode) => onChange(mode === "night")}
      iconsOnPhone
    />
  );
}

interface LandingNavProps {
  /** Day/night toggle; omitted on pages with a fixed look (privacy). */
  toggle?: DayNightToggleProps;
  /** Lie over the hero instead of taking its own row. */
  overlay?: boolean;
}

/**
 * The top bar of every public page. The logo always goes to the landing page
 * at "/", signed in or not; signed in, the Dashboard chip goes to the app.
 */
export function LandingNav({ toggle, overlay = false }: LandingNavProps) {
  const visitor = useVisitor();
  return (
    <header className={overlay ? "absolute inset-x-0 top-0 z-20 font-display" : "relative z-20 font-display"}>
      <nav aria-label="Main" className="flex items-center justify-between gap-4 px-4 py-4 md:px-7 md:py-[18px]">
        <Link to="/" className="flex items-center gap-2 font-display text-[21px] font-extrabold tracking-[-0.02em]">
          <TentGlyph className="h-[22px] w-[22px]" />
          CampBuddy
        </Link>
        <div className="flex items-center gap-4 text-sm md:gap-[18px]">
          <a href="/#how-it-works" className="hidden opacity-85 hover:opacity-100 md:inline">How it works</a>
          {visitor === "signed-out" && <Link to="/login" className="opacity-85 hover:opacity-100">Log in</Link>}
          {visitor === "signed-in" && (
            <Link to={DASHBOARD_PATH} className={buttonClasses({ variant: "chip", size: "sm" })}>
              Dashboard
            </Link>
          )}
          {toggle && <DayNightToggle {...toggle} />}
        </div>
      </nav>
    </header>
  );
}
