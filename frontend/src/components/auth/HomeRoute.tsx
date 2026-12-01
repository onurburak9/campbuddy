import { useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { Spinner } from "../ui/Spinner";
import { LandingPage } from "../landing/LandingPage";
import { RedirectToLogin } from "./ProtectedRoute";

/**
 * Guards the dashboard URLs (`/`, `/scans/...`). Signed-in users get the
 * dashboard. Signed-out visitors to `/` get the public landing page; to any
 * other dashboard URL they're sent to login, like ProtectedRoute.
 */
export function HomeRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const { pathname } = useLocation();
  if (isLoading) return <div className="flex h-screen items-center justify-center"><Spinner /></div>;
  if (!isAuthenticated) return pathname === "/" ? <LandingPage /> : <RedirectToLogin />;
  return <>{children}</>;
}
