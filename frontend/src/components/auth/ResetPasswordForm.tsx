import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { ApiError } from "../../api/client";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { AuthActions, AuthError, AuthHeading } from "./AuthLayout";
import { DASHBOARD_PATH } from "../../lib/scanRoutes";

export function ResetPasswordForm() {
  const { resetPassword } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    setBusy(true);
    try {
      await resetPassword(token, password);
      navigate(DASHBOARD_PATH);
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) setError(err.message);
      else setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <AuthHeading eyebrow="almost back" title="Set a new password">
        At least 8 characters, and you're back at camp.
      </AuthHeading>
      <div className="space-y-3">
        <Input id="password" label="New password" type="password" autoComplete="new-password"
          value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required />
        <Input id="confirm-password" label="Confirm password" type="password" autoComplete="new-password"
          value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} minLength={8} required />
      </div>
      {error && (
        <AuthError>
          {error} <Link to="/forgot-password" className="font-bold underline">Request a new link</Link>
        </AuthError>
      )}
      <AuthActions>
        <Button type="submit" disabled={busy} className="ml-auto">
          {busy ? "Saving…" : "Save password"}
        </Button>
      </AuthActions>
    </form>
  );
}
