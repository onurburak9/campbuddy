import { useEffect, useState } from "react";
import { useMatch, useNavigate } from "react-router-dom";
import { useScan } from "../../hooks/useScans";
import { useAuth } from "../../contexts/AuthContext";
import { ApiError } from "../../api/client";
import { Tabs } from "../ui/Tabs";
import { Spinner } from "../ui/Spinner";
import { ScanDetailHeader } from "./ScanDetailHeader";
import { ScanNotFound } from "./ScanNotFound";
import { OverviewTab } from "./OverviewTab";
import { ResultsTab } from "./ResultsTab";
import { RunHistoryTab } from "./RunHistoryTab";
import { SettingsTab } from "./SettingsTab";
import { SCAN_PATH_PATTERN, parseScanTab, scanPath, type ScanTab } from "../../lib/scanRoutes";

const TABS: { id: ScanTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "results", label: "Results" },
  { id: "runs", label: "Run history" },
  { id: "settings", label: "Settings" },
];

export function ScanDetailPanel({ scanId, onDeleted }: { scanId: number; onDeleted: () => void }) {
  const { data: scan, isLoading, error } = useScan(scanId);
  const navigate = useNavigate();
  const { user } = useAuth();
  // The tab lives in the URL (/scans/:id/<tab>); an unknown segment shows Overview.
  const activeTab = parseScanTab(useMatch(SCAN_PATH_PATTERN)?.params.tab);
  // Replace, not push: back from a scan returns to the list, not through every tab clicked.
  const setActiveTab = (tab: ScanTab) => navigate(scanPath(scanId, tab), { replace: true });
  // The Settings tab shows a summary until someone edits; the header's Edit goes straight to the form.
  const [editing, setEditing] = useState(false);
  useEffect(() => setEditing(false), [scanId]);

  if (error && !scan)
    return <ScanNotFound message={error instanceof ApiError && error.status === 404 ? "Scan not found" : "Couldn't load this scan"} />;
  if (isLoading || !scan)
    return <div className="flex flex-1 items-center justify-center"><Spinner /></div>;

  // Cart states (auto-hold) are for admins who turned it on. Everyone else
  // finds the site here and books it themselves.
  const showCart = !!user?.is_admin && scan.auto_book;

  return (
    <section className="flex flex-1 flex-col overflow-hidden">
      <div className="space-y-[18px] px-4 pt-5 md:px-7 md:pt-[22px]">
        <ScanDetailHeader scan={scan} tab={activeTab} onDeleted={onDeleted} onEdit={() => { setEditing(true); setActiveTab("settings"); }} />
        <div className="overflow-x-auto">
          <Tabs label="Scan sections" tabs={TABS} active={activeTab} onChange={(id) => setActiveTab(id as ScanTab)} />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-8 pt-4 md:px-7" key={scan.id}>
        {activeTab === "overview" && <OverviewTab scan={scan} showCart={showCart} />}
        {activeTab === "results" && <ResultsTab scanId={scan.id} showCart={showCart} />}
        {activeTab === "runs" && <RunHistoryTab scanId={scan.id} />}
        {activeTab === "settings" && <SettingsTab scan={scan} editing={editing} onEditingChange={setEditing} />}
      </div>
    </section>
  );
}
