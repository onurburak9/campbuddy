import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { ApiError } from "../../api/client";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { AuthActions, AuthError, AuthFootnote, AuthHeading, footnoteLinkClasses } from "./AuthLayout";
import { DASHBOARD_PATH } from "../../lib/scanRoutes";

export function RegisterForm() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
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
      await register(email, password);
      navigate(DASHBOARD_PATH);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || err.status === 403)) setError(err.message);
      else setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <AuthHeading eyebrow="new here" title="Create an account">
        Pick a campground next. We'll keep watch.
      </AuthHeading>
      <div className="space-y-3">
        <Input id="email" label="Email" type="email" autoComplete="email"
          value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Input id="password" label="Password" type="password" autoComplete="new-password"
          value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required />
        <Input id="confirm-password" label="Confirm password" type="password" autoComplete="new-password"
          value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} minLength={8} required />
      </div>
      {error && <AuthError>{error}</AuthError>}
      <AuthActions>
        <Button type="submit" disabled={busy} className="ml-auto">
          {busy ? "Creating account…" : "Create account"}
        </Button>
      </AuthActions>
      <AuthFootnote>
        Already have an account? <Link to="/login" className={footnoteLinkClasses}>Log in</Link>
      </AuthFootnote>
    </form>
  );
}
