import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { AuthLayout } from "./AuthLayout";
import { LoginForm } from "./LoginForm";
import { Spinner } from "../ui/Spinner";
import { loginRedirectTarget } from "../../lib/loginRedirect";

export function LoginPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <div className="flex h-screen items-center justify-center"><Spinner /></div>;
  // Same target as LoginForm, so whichever navigation wins after sign-in lands in the same place.
  if (isAuthenticated) return <Navigate to={loginRedirectTarget(location)} replace />;
  return (
    <AuthLayout>
      <LoginForm />
    </AuthLayout>
  );
}
