import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { auth } from "../../api/auth";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { AuthActions, AuthError, AuthHeading, quietLinkClasses } from "./AuthLayout";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await auth.forgotPassword(email);
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  if (submitted) {
    return (
      <div>
        <AuthHeading eyebrow="on its way" title="Check your email">
          If there's an account for {email}, we've sent it a link to set a new password. The link works for 30 minutes.
        </AuthHeading>
        <Link to="/login" className={quietLinkClasses}>Back to log in</Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit}>
      <AuthHeading eyebrow="it happens" title="Forgot password?">
        Tell us your email and we'll send a link to set a new one.
      </AuthHeading>
      <Input id="email" label="Email" type="email" autoComplete="email"
        value={email} onChange={(e) => setEmail(e.target.value)} required />
      {error && <AuthError>{error}</AuthError>}
      <AuthActions>
        <Link to="/login" className={quietLinkClasses}>Back to log in</Link>
        <Button type="submit" disabled={busy}>
          {busy ? "Sending…" : "Send link"}
        </Button>
      </AuthActions>
    </form>
  );
}
