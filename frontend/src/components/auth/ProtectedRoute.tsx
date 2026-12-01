import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { Spinner } from "../ui/Spinner";
import { locationPath, type LoginRedirectState } from "../../lib/loginRedirect";

/** Sends a signed-out visitor to /login, remembering the page they were trying to open. */
export function RedirectToLogin() {
  const location = useLocation();
  const state: LoginRedirectState = { from: locationPath(location) };
  return <Navigate to="/login" replace state={state} />;
}

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <div className="flex h-screen items-center justify-center"><Spinner /></div>;
  if (!isAuthenticated) return <RedirectToLogin />;
  return <>{children}</>;
}
