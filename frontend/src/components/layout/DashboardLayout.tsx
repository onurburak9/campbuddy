import { useState } from "react";
import { useMatch, useNavigate } from "react-router-dom";
import { IconSidebar } from "./IconSidebar";
import { MobileTopBar } from "./MobileTopBar";
import { ScanListPanel } from "./ScanListPanel";
import { ScanDetailPanel } from "../scans/ScanDetailPanel";
import { ScanNotFound } from "../scans/ScanNotFound";
import { WelcomePanel } from "../scans/WelcomePanel";
import { ScanWizardPanel } from "../wizard/ScanWizardPanel";
import { DASHBOARD_PATH, NEW_SCAN_PATH, SCAN_PATH_PATTERN, parseScanId, scanPath } from "../../lib/scanRoutes";
import { cn } from "../../lib/cn";

export function DashboardLayout() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // The open scan and the wizard come from the URL. Check the wizard first:
  // the scan pattern also matches /scans/new (with scanId "new").
  const wizardOpen = useMatch(NEW_SCAN_PATH) != null;
  const scanMatch = useMatch(SCAN_PATH_PATTERN);
  const onScanRoute = !wizardOpen && scanMatch != null;
  const selectedScanId = onScanRoute ? parseScanId(scanMatch.params.scanId) : null;

  const showingDetail = wizardOpen || onScanRoute;
  // Opening a scan or the wizard pushes a history entry, so browser back returns to the list.
  const selectScan = (id: number) => { if (id !== selectedScanId) navigate(scanPath(id)); };
  const openWizard = () => navigate(NEW_SCAN_PATH);
  const back = () => navigate(DASHBOARD_PATH);

  return (
    <div className="flex h-screen overflow-hidden bg-sand-50 dark:bg-[#0D0D0D]">
      <IconSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        <MobileTopBar
          title="Scans"
          {...(showingDetail
            ? { onBack: back }
            : { onOpenSidebar: () => setSidebarOpen(true), onNewScan: openWizard })}
        />
        <div className="flex flex-1 overflow-hidden">
          <div className={cn("min-w-0", showingDetail ? "hidden md:flex" : "flex w-full md:w-auto")}>
            <ScanListPanel
              selectedScanId={selectedScanId}
              onSelect={selectScan}
              onNewScan={openWizard}
            />
          </div>
          <div className={cn("flex-1 overflow-hidden", showingDetail ? "flex" : "hidden md:flex")}>
            {wizardOpen ? (
              <ScanWizardPanel
                onClose={back}
                // Replace the spent wizard entry, so back from the new scan goes to the list.
                onCreated={(id) => navigate(scanPath(id), { replace: true })}
              />
            ) : onScanRoute ? (
              selectedScanId != null ? (
                // Replace on delete, so back doesn't land on the deleted scan.
                <ScanDetailPanel scanId={selectedScanId} onDeleted={() => navigate(DASHBOARD_PATH, { replace: true })} />
              ) : (
                <ScanNotFound />
              )
            ) : (
              <WelcomePanel />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
