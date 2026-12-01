import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { LoginPage } from "./components/auth/LoginPage";
import { RegisterPage } from "./components/auth/RegisterPage";
import { ForgotPasswordPage } from "./components/auth/ForgotPasswordPage";
import { ResetPasswordPage } from "./components/auth/ResetPasswordPage";
import { DashboardLayout } from "./components/layout/DashboardLayout";
import { SettingsPage } from "./components/settings/SettingsPage";
import { AdminPage } from "./components/admin/AdminPage";
import { LandingPage } from "./components/landing/LandingPage";
import { PrivacyPage } from "./components/landing/PrivacyPage";
import { DesignPage } from "./components/design/DesignPage";
import { DASHBOARD_PATH, NEW_SCAN_PATH, SCAN_PATH_PATTERN } from "./lib/scanRoutes";
import { ModeProvider } from "./contexts/ModeContext";

/** Every route in the app. Split from App so tests can mount it in a MemoryRouter. */
export function AppRoutes() {
  return (
    <Routes>
      {/* Public, signed in or not. */}
      <Route path="/" element={<LandingPage />} />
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
      <Route element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
        <Route path={DASHBOARD_PATH} element={null} />
        <Route path={NEW_SCAN_PATH} element={null} />
        <Route path={SCAN_PATH_PATTERN} element={null} />
      </Route>
      <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
    </Routes>
  );
}

export default function App() {
  return (
    // One day/night mode for every page, public or signed in.
    <ModeProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ModeProvider>
  );
}
