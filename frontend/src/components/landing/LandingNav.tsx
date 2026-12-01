import { Link } from "react-router-dom";
import { MoonIcon, SunIcon, TentGlyph } from "./icons";

interface DayNightToggleProps {
  night: boolean;
  onChange: (night: boolean) => void;
}

export function DayNightToggle({ night, onChange }: DayNightToggleProps) {
  const button = (isNight: boolean, label: string, Icon: typeof SunIcon) => {
    const active = night === isNight;
    return (
      <button
        type="button"
        aria-pressed={active}
        onClick={() => onChange(isNight)}
        className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[13px] font-semibold transition-colors duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-campfire-300 md:px-3.5"
        style={active ? { backgroundColor: "var(--toggle-on-bg)", color: "var(--toggle-on-fg)" } : undefined}
      >
        <Icon className="h-[15px] w-[15px]" />
        <span className="sr-only md:not-sr-only">{label}</span>
      </button>
    );
  };
  return (
    <div role="group" aria-label="Day or night" className="lp-chip flex rounded-full p-1 transition-colors duration-[900ms]">
      {button(false, "Day", SunIcon)}
      {button(true, "Night", MoonIcon)}
    </div>
  );
}

interface LandingNavProps {
  /** Day/night toggle; omitted on pages with a fixed look (privacy). */
  toggle?: DayNightToggleProps;
  /** Lie over the hero instead of taking its own row. */
  overlay?: boolean;
}

export function LandingNav({ toggle, overlay = false }: LandingNavProps) {
  return (
    <header className={overlay ? "absolute inset-x-0 top-0 z-20" : "relative z-20"}>
      <nav aria-label="Main" className="flex items-center justify-between gap-4 px-4 py-4 md:px-7 md:py-[18px]">
        <Link to="/" className="flex items-center gap-2 font-display text-[21px] font-extrabold tracking-[-0.02em]">
          <TentGlyph className="h-[22px] w-[22px]" />
          CampBuddy
        </Link>
        <div className="flex items-center gap-4 text-sm md:gap-[18px]">
          <a href="/#how-it-works" className="hidden opacity-85 hover:opacity-100 md:inline">How it works</a>
          <Link to="/login" className="opacity-85 hover:opacity-100">Log in</Link>
          {toggle && <DayNightToggle {...toggle} />}
        </div>
      </nav>
    </header>
  );
}
