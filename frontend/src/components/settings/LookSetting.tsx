import { ModeSettingSwitch } from "../mode/ModeSwitches";

/** Account settings → Look. It applies right away and isn't part of Save. */
export function LookSetting() {
  return (
    <section aria-labelledby="settings-look" className="rounded-[18px] border border-line bg-surface px-[22px] py-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id="settings-look" className="text-[17px] font-bold text-ink">
          Look
        </h2>
        <ModeSettingSwitch label="Look" />
      </div>
      <p className="mt-2 text-[12.5px] text-soft">Day or night on every page, on this device. Changes right away.</p>
    </section>
  );
}
