import { Navigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { AuthLayout } from "./AuthLayout";
import { ResetPasswordForm } from "./ResetPasswordForm";

export function ResetPasswordPage() {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <AuthLayout loading />;
  if (isAuthenticated) return <Navigate to="/" replace />;
  return (
    <AuthLayout>
      <ResetPasswordForm />
    </AuthLayout>
  );
}
