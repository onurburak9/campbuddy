import { ModeSettingSwitch } from "../mode/ModeSwitches";

/** Account settings → Look. It applies right away and isn't part of Save. */
export function LookSetting() {
  return (
    <section aria-labelledby="settings-look" className="space-y-2">
      <h2 id="settings-look" className="text-lg font-bold text-ink">
        Look
      </h2>
      <p className="text-sm text-soft">Day or night on every page, on this device.</p>
      <ModeSettingSwitch label="Look" />
    </section>
  );
}
