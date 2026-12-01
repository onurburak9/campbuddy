import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { HomeRoute } from "./components/auth/HomeRoute";
import { LoginPage } from "./components/auth/LoginPage";
import { RegisterPage } from "./components/auth/RegisterPage";
import { ForgotPasswordPage } from "./components/auth/ForgotPasswordPage";
import { ResetPasswordPage } from "./components/auth/ResetPasswordPage";
import { DashboardLayout } from "./components/layout/DashboardLayout";
import { SettingsPage } from "./components/settings/SettingsPage";
import { AdminPage } from "./components/admin/AdminPage";
import { PrivacyPage } from "./components/landing/PrivacyPage";
import { DesignPage } from "./components/design/DesignPage";
import { NEW_SCAN_PATH, SCAN_PATH_PATTERN } from "./lib/scanRoutes";
import { ModeProvider } from "./contexts/ModeContext";

export default function App() {
  return (
    // One day/night mode for every page, public or signed in.
    <ModeProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/design" element={<DesignPage />} />
          {/* One dashboard element for every scan URL, so moving between them doesn't
              remount it (the scan list keeps its scroll position). DashboardLayout reads
              the open scan, tab and wizard from the URL itself; the child routes only
              decide which URLs belong to it. */}
          <Route element={<HomeRoute><DashboardLayout /></HomeRoute>}>
            <Route path="/" element={null} />
            <Route path={NEW_SCAN_PATH} element={null} />
            <Route path={SCAN_PATH_PATTERN} element={null} />
          </Route>
          <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
        </Routes>
      </BrowserRouter>
    </ModeProvider>
  );
}
