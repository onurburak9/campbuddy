import { type ReactNode } from "react";
import { LandingNav } from "../landing/LandingNav";
import { useMode } from "../../contexts/ModeContext";
import { Spinner } from "../ui/Spinner";
import { cn } from "../../lib/cn";
import { Illustration } from "../ui/Illustration";
import ridgeUrl from "../../assets/sky/ridge.svg";
import sunUrl from "../../assets/sky/sun.svg";
import moonUrl from "../../assets/sky/moon.svg";

interface AuthLayoutProps {
  children?: ReactNode;
  /** While the session check is out: the same sky and top bar, with a spinner in place of the card. */
  loading?: boolean;
}

/**
 * Log in, register and the password pages: the landing page's sky, with a
 * frosted card in the middle and a low-poly ridge with a small camp (rendered
 * illustrations: pines, tent, campfire, a fox) along the bottom.
 * Day and night are the site-wide mode (ModeContext), set on <html>.
 * Mockup: docs/design/app-mockups.html ("Log in").
 */
export function AuthLayout({ children, loading = false }: AuthLayoutProps) {
  const night = useMode().mode === "night";
  return (
    <div
      className="relative flex min-h-screen flex-col overflow-hidden bg-sky font-display text-ink transition-colors duration-[900ms]"
    >
      <SkyOrb night={night} />
      <img
        src={ridgeUrl}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[170px] w-full select-none object-cover object-bottom md:h-[230px]"
      />
      <Camp night={night} />
      <LandingNav toggle />
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-[130px] pt-2 md:pb-[90px]">
        {loading ? (
          <Spinner />
        ) : (
          <div className="w-full max-w-[400px] rounded-[22px] border border-chipline bg-chip px-6 pb-[26px] pt-[30px] backdrop-blur-[14px] md:px-[30px]">
            {children}
          </div>
        )}
      </main>
    </div>
  );
}

/** The sun by day and the moon at night, in the top corner. They cross-fade with the sky. */
function SkyOrb({ night }: { night: boolean }) {
  const orb = "absolute inset-0 h-full w-full transition-opacity duration-[900ms]";
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute right-[calc(6%_-_18px)] top-[78px] h-[72px] w-[72px] select-none md:right-[calc(9%_-_18px)] md:top-[calc(16%_-_18px)] md:h-[92px] md:w-[92px]"
    >
      <img src={sunUrl} alt="" className={cn(orb, night ? "opacity-0" : "opacity-100")} />
      <img src={moonUrl} alt="" className={cn(orb, night ? "opacity-100" : "opacity-0")} />
    </div>
  );
}

/**
 * The camp on the ridge, and a few birds in the sky. The pictures are lit for
 * day, so at night they're dimmed and cooled to sit in the dark, all but the
 * campfire, which keeps its glow.
 */
function Camp({ night }: { night: boolean }) {
  const dim = cn("transition-[filter] duration-[900ms]", night && "brightness-[.55] saturate-[.75] hue-rotate-[8deg]");
  return (
    <div aria-hidden="true" className="pointer-events-none select-none">
      <div className="absolute bottom-1 left-1/2 flex -translate-x-1/2 items-end gap-0 md:bottom-2">
        <Illustration name="pines" width={150} className={cn("-mr-6 h-auto w-[96px] md:w-[150px]", dim)} />
        <Illustration name="tent" width={130} className={cn("h-auto w-[84px] md:w-[130px]", dim)} />
        <Illustration
          name="campfire"
          width={70}
          className={cn("-ml-1 h-auto w-[46px] md:w-[70px]", night && "drop-shadow-[0_0_14px_rgba(255,154,61,0.55)]")}
        />
        <Illustration name="fox" width={78} className={cn("ml-2 h-auto w-[52px] md:w-[78px]", dim)} />
      </div>
      <Illustration
        name="birds"
        width={150}
        className={cn("absolute left-[8%] top-[22%] hidden h-auto w-[150px] opacity-80 md:block", dim)}
      />
    </div>
  );
}

/** The eyebrow, title and one line at the top of each auth card. */
export function AuthHeading({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <div className="mb-5">
      <p className="font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-soft">{eyebrow}</p>
      <h1 className="mb-1 mt-1.5 text-[32px] font-[780] leading-tight tracking-[-0.03em]">{title}</h1>
      <p className="text-[14.5px] leading-snug text-soft">{children}</p>
    </div>
  );
}

/** The row under the fields: a quiet link on the left, the one orange button on the right. */
export function AuthActions({ children }: { children: ReactNode }) {
  return <div className="mt-[18px] flex items-center justify-between gap-3">{children}</div>;
}

/** A centered note at the bottom of the card, like "New here? Start watching, free". */
export function AuthFootnote({ children }: { children: ReactNode }) {
  return <p className="mt-[18px] text-center text-[12.5px] text-soft">{children}</p>;
}

export function AuthError({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-[13px] text-warn">{children}</p>;
}

/** A quiet text link, such as "Forgot password?" beside the main button. */
export const quietLinkClasses =
  "rounded-full text-[13px] font-bold text-soft transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** The bold link inside a footnote. */
export const footnoteLinkClasses = "font-bold text-ink hover:underline";
