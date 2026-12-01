import { useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { IconSidebar } from "../layout/IconSidebar";
import { MobileTopBar } from "../layout/MobileTopBar";
import { Tabs } from "../ui/Tabs";
import { AdminUsersTab } from "./AdminUsersTab";
import { AdminScansTab } from "./AdminScansTab";
import { DASHBOARD_PATH } from "../../lib/scanRoutes";

const TABS = [
  { id: "users", label: "Users" },
  { id: "scans", label: "Scans" },
];

export function AdminPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // The tab and the owner filter live in the URL (?tab=scans&owner=12), so a
  // filtered view can be shared and survives a reload. Users is the default.
  const [params, setParams] = useSearchParams();
  const activeTab = params.get("tab") === "scans" ? "scans" : "users";
  const ownerParam = Number(params.get("owner"));
  const ownerId = activeTab === "scans" && Number.isInteger(ownerParam) && ownerParam > 0 ? ownerParam : null;
  const show = (tab: string, owner: number | null = null) =>
    setParams(tab === "users" ? {} : owner ? { tab, owner: String(owner) } : { tab }, { replace: true });

  if (user && !user.is_admin) return <Navigate to={DASHBOARD_PATH} replace />;

  return (
    <div className="flex h-screen overflow-hidden bg-page">
      <IconSidebar
        onOpenScans={() => navigate(DASHBOARD_PATH)}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      {/* min-w-0: a wide table scrolls inside its panel instead of widening the page. */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <MobileTopBar title="Admin" onOpenSidebar={() => setSidebarOpen(true)} />
        <main className="flex flex-1 flex-col overflow-y-auto px-4 py-6 md:px-7 md:py-[22px]">
          <p className="font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-soft">admin</p>
          <h1 className="mb-3.5 mt-1.5 text-[30px] font-[780] tracking-[-0.03em] text-ink">People and scans</h1>
          <div>
            <Tabs label="Admin sections" tabs={TABS} active={activeTab} onChange={(tab) => show(tab)} />
          </div>
          <div className="mt-4">
            {activeTab === "users" ? (
              <AdminUsersTab onShowScans={(id) => show("scans", id)} />
            ) : (
              <AdminScansTab ownerId={ownerId} onFilterOwner={(id) => show("scans", id)} onClearOwner={() => show("scans")} />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
