import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useScans } from "../../hooks/useScans";
import { NEW_SCAN_PATH } from "../../lib/scanRoutes";
import { hasSeenWelcomeTour, startWelcomeTour } from "../../lib/tour";
import { FirstScanPrompt } from "./FirstScanPrompt";

/** The page when no scan is open: on a first visit, an invitation to start one. */
export function WelcomePanel() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: scans } = useScans();
  const atLimit = !!user && user.scans_used >= user.scan_limit;
  const hasScans = !!scans && scans.length > 0;

  useEffect(() => {
    if (hasSeenWelcomeTour()) return;
    return startWelcomeTour();
  }, []);

  return (
    <div className="flex flex-1 items-center justify-center py-10">
      <FirstScanPrompt
        title={hasScans ? "Pick a scan to see how it's doing." : "Pick your first campground."}
        text={
          hasScans
            ? "Or start another. We'll keep watch over that one too."
            : "We'll keep watch and tell you the moment a site opens."
        }
        onNewScan={() => navigate(NEW_SCAN_PATH)}
        disabled={atLimit}
      >
        <button
          type="button"
          onClick={startWelcomeTour}
          className="mt-4 rounded-full text-[13px] font-bold text-soft transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Take the tour
        </button>
      </FirstScanPrompt>
    </div>
  );
}
