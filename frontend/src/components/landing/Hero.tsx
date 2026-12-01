import { Suspense, lazy } from "react";
import { Link } from "react-router-dom";
import { HERO } from "./content";

// three.js lands in its own chunk; the text and buttons paint without it.
const CampsiteScene = lazy(() => import("./scene/CampsiteScene"));

function Headline({ night }: { night: boolean }) {
  const line = (lines: string[], active: boolean) => (
    <span
      aria-hidden={!active}
      className={`[grid-area:1/1] md:whitespace-nowrap transition-opacity duration-[800ms] ease-out motion-safe:transition-[opacity,transform] ${
        active ? "opacity-100" : "opacity-0 motion-safe:translate-y-1.5"
      }`}
    >
      {lines[0]}
      <br />
      {lines[1]}
    </span>
  );
  return (
    <h1 className="my-3.5 grid font-display text-[40px] font-[780] leading-[0.98] tracking-[-0.035em] md:my-[18px] md:text-[clamp(40px,5.4vw,72px)]">
      {line(HERO.headline.day, !night)}
      {line(HERO.headline.night, night)}
    </h1>
  );
}

export function Hero({ night }: { night: boolean }) {
  return (
    <section id="top" className="relative overflow-hidden" style={{ minHeight: "max(600px, 100svh)" }}>
      <Suspense fallback={null}>
        <CampsiteScene night={night} />
      </Suspense>
      {/* Clicks and drags fall through to the scene except on the links. */}
      <div className="pointer-events-none relative z-10 flex min-h-[inherit] items-start px-[18px] pt-[78px] md:items-center md:px-[6vw] md:pt-0">
        <div className="max-w-none md:max-w-[460px]">
          <p className="lp-soft font-code text-xs uppercase tracking-[0.07em]">{HERO.eyebrow}</p>
          <Headline night={night} />
          <p className="lp-soft mb-[18px] max-w-[400px] text-[15.5px] leading-[1.45] md:mb-[26px] md:text-lg">{HERO.sentence}</p>
          <div className="pointer-events-auto flex flex-wrap gap-3">
            <Link to="/register" className="lp-btn-primary rounded-full px-[22px] py-[13px] text-[15px] font-bold">
              {HERO.primaryCta}
            </Link>
            <a href="#how-it-works" className="lp-chip rounded-full px-[22px] py-[13px] text-[15px] font-bold">
              {HERO.secondaryCta}
            </a>
          </div>
          <ul className="lp-soft mt-6 hidden gap-[18px] text-[13.5px] md:flex">
            {HERO.rules.map((r) => <li key={r} className="lp-dot">{r}</li>)}
          </ul>
        </div>
      </div>
      <p className="lp-soft pointer-events-none absolute bottom-[18px] left-1/2 z-10 hidden -translate-x-1/2 text-xs md:block [@media(pointer:coarse)]:hidden">
        {HERO.dragHint}
      </p>
    </section>
  );
}
