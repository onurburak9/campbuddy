import { useState, type FormEvent } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { ApiError } from "../../api/client";
import { loginRedirectTarget } from "../../lib/loginRedirect";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { AuthActions, AuthError, AuthFootnote, AuthHeading, footnoteLinkClasses, quietLinkClasses } from "./AuthLayout";

export function LoginForm() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email, password);
      navigate(loginRedirectTarget(location), { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setError("Invalid email or password");
      else setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <AuthHeading eyebrow="welcome back" title="Log in">
        We've been keeping watch.
      </AuthHeading>
      <div className="space-y-3">
        <Input id="email" label="Email" type="email" autoComplete="email"
          value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Input id="password" label="Password" type="password" autoComplete="current-password"
          value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      {error && <AuthError>{error}</AuthError>}
      <AuthActions>
        <Link to="/forgot-password" className={quietLinkClasses}>Forgot password?</Link>
        <Button type="submit" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </Button>
      </AuthActions>
      <AuthFootnote>
        New here? <Link to="/register" className={footnoteLinkClasses}>Start watching, free</Link>
      </AuthFootnote>
    </form>
  );
}
