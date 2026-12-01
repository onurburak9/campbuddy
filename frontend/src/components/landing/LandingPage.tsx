import { LandingNav } from "./LandingNav";
import { Hero } from "./Hero";
import { HowItWorks } from "./HowItWorks";
import { HowWeCamp } from "./HowWeCamp";
import { FinalCta } from "./FinalCta";
import { ContourDivider } from "./ContourDivider";
import { LandingFooter } from "./LandingFooter";
import { useMode } from "../../contexts/ModeContext";

/**
 * Public page at "/" for everyone, signed in or not. It follows the site-wide
 * day/night mode (ModeContext), and its nav toggle sets that mode for every
 * page. Design: docs/superpowers/specs/2026-12-01-landing-page-redesign-design.md
 */
export function LandingPage() {
  const { mode } = useMode();
  return (
    <div className="landing relative min-h-screen font-display">
      <LandingNav overlay toggle />
      <main>
        <Hero night={mode === "night"} />
        <ContourDivider />
        <HowItWorks />
        <ContourDivider />
        <HowWeCamp />
        <ContourDivider />
        <FinalCta />
      </main>
      <LandingFooter />
    </div>
  );
}
