import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { IconSidebar } from "../layout/IconSidebar";
import { MobileTopBar } from "../layout/MobileTopBar";
import { ProfileForm } from "./ProfileForm";
import { LookSetting } from "./LookSetting";
import { DASHBOARD_PATH } from "../../lib/scanRoutes";

export function SettingsPage() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  return (
    <div className="flex h-screen overflow-hidden bg-sand-50 dark:bg-[#0D0D0D]">
      <IconSidebar
        onOpenScans={() => navigate(DASHBOARD_PATH)}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <div className="flex flex-1 flex-col overflow-hidden">
        <MobileTopBar title="Settings" onOpenSidebar={() => setSidebarOpen(true)} />
        <div className="flex flex-1 items-start justify-center overflow-y-auto p-6 md:p-10">
          <div className="w-full max-w-md space-y-8">
            <ProfileForm />
            <LookSetting />
          </div>
        </div>
      </div>
    </div>
  );
}
