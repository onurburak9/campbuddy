import { Navigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { AuthLayout } from "./AuthLayout";
import { RegisterForm } from "./RegisterForm";
import { DASHBOARD_PATH } from "../../lib/scanRoutes";

export function RegisterPage() {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <AuthLayout loading scene="signup" />;
  if (isAuthenticated) return <Navigate to={DASHBOARD_PATH} replace />;
  return (
    <AuthLayout scene="signup">
      <RegisterForm />
    </AuthLayout>
  );
}
