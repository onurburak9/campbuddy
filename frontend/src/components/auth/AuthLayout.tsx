import { type ReactNode } from "react";
import { NaturePanel } from "./NaturePanel";
import { DayNightSwitch } from "../mode/ModeSwitches";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid h-screen grid-cols-1 md:grid-cols-2">
      <NaturePanel />
      <div className="relative flex items-center justify-center bg-sand-50 p-8 dark:bg-[#0D0D0D]">
        {/* The site-wide mode, until these pages get the public top bar (#113, #116). */}
        <div className="absolute right-4 top-4 md:right-6 md:top-6">
          <DayNightSwitch />
        </div>
        {children}
      </div>
    </div>
  );
}
