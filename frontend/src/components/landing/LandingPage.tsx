import { LandingNav } from "./LandingNav";
import { Hero } from "./Hero";
import { HowItWorks } from "./HowItWorks";
import { HowWeCamp } from "./HowWeCamp";
import { FinalCta } from "./FinalCta";
import { LandingFooter } from "./LandingFooter";
import { useDayNight } from "./dayNight";

/**
 * Public page at "/" for everyone, signed in or not. The whole page follows its own
 * day/night toggle (default: the visitor's clock). It is independent of the
 * dashboard's theme. Design: docs/superpowers/specs/2026-12-01-landing-page-redesign-design.md
 */
export function LandingPage() {
  const [night, setNight] = useDayNight();
  return (
    <div className="landing relative min-h-screen font-display" data-mode={night ? "night" : "day"}>
      <LandingNav overlay toggle={{ night, onChange: setNight }} />
      <main>
        <Hero night={night} />
        <HowItWorks />
        <HowWeCamp />
        <FinalCta />
      </main>
      <LandingFooter />
    </div>
  );
}
