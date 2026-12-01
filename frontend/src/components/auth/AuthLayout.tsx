import { type ReactNode } from "react";
import { LandingNav } from "../landing/LandingNav";
import { NaturePanel } from "./NaturePanel";

/** Log in, register and the password pages, under the shared public nav and its Day/Night switch. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <LandingNav toggle />
      <div className="grid flex-1 grid-cols-1 md:grid-cols-2">
        <NaturePanel />
        <div className="flex items-center justify-center bg-sand-50 p-8 dark:bg-[#0D0D0D]">
          {children}
        </div>
      </div>
    </div>
  );
}
