import { Navigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { AuthLayout } from "./AuthLayout";
import { ForgotPasswordForm } from "./ForgotPasswordForm";
import { DASHBOARD_PATH } from "../../lib/scanRoutes";

export function ForgotPasswordPage() {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <AuthLayout loading scene="reset" />;
  if (isAuthenticated) return <Navigate to={DASHBOARD_PATH} replace />;
  return (
    <AuthLayout scene="reset">
      <ForgotPasswordForm />
    </AuthLayout>
  );
}
