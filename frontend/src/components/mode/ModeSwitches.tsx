import { useMode, type ModeSetting } from "../../contexts/ModeContext";
import type { Mode } from "../../styles/tokens";
import { Segmented, type SegmentedOption } from "../ui/Segmented";
import { MoonIcon, SunIcon } from "../ui/icons";

// The site-wide mode's two switches. Both set the same setting (ModeContext),
// so a pick on any page applies to every page.

const DAY_NIGHT: SegmentedOption<Mode>[] = [
  { value: "day", label: "Day", icon: SunIcon },
  { value: "night", label: "Night", icon: MoonIcon },
];

const SETTINGS: SegmentedOption<ModeSetting>[] = [
  { value: "system", label: "Match my device" },
  { value: "day", label: "Day" },
  { value: "night", label: "Night" },
];

/** Day / Night, for the public pages' top bar. Shows what the site shows now. */
export function DayNightSwitch({ label = "Day or night" }: { label?: string }) {
  const { mode, setSetting } = useMode();
  return <Segmented label={label} options={DAY_NIGHT} value={mode} onChange={setSetting} iconsOnPhone />;
}

/** Match my device / Day / Night, for account settings and the rules page. */
export function ModeSettingSwitch({ label }: { label: string }) {
  const { setting, setSetting } = useMode();
  return <Segmented label={label} options={SETTINGS} value={setting} onChange={setSetting} />;
}
