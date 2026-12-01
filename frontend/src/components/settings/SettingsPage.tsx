import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { IconSidebar } from "../layout/IconSidebar";
import { MobileTopBar } from "../layout/MobileTopBar";
import { ProfileForm } from "./ProfileForm";
import { LookSetting } from "./LookSetting";
import { DASHBOARD_PATH } from "../../lib/scanRoutes";

export function SettingsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  return (
    <div className="flex h-screen overflow-hidden bg-page">
      <IconSidebar
        onOpenScans={() => navigate(DASHBOARD_PATH)}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      {/* min-w-0: a wide table scrolls inside its panel instead of widening the page. */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <MobileTopBar title="Settings" onOpenSidebar={() => setSidebarOpen(true)} />
        <main className="flex-1 overflow-y-auto px-4 py-6 md:px-7 md:py-[22px]">
          <div className="w-full max-w-[720px]">
            <p className="font-code text-[11px] font-semibold uppercase tracking-[0.08em] text-soft">your account</p>
            <h1 className="mb-[18px] mt-1.5 text-[30px] font-[780] tracking-[-0.03em] text-ink">Settings</h1>
            <ProfileForm isAdmin={!!user?.is_admin} between={<LookSetting />} />
          </div>
        </main>
      </div>
    </div>
  );
}
