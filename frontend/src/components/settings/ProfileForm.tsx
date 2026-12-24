import { useId, useState, type ReactNode } from "react";
import { useProfile, useUpdateProfile } from "../../hooks/useProfile";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { Toggle } from "../ui/Toggle";
import { Spinner } from "../ui/Spinner";
import { ApiError } from "../../api/client";
import type { Profile, ProfileUpdatePayload } from "../../types";

const PANEL = "rounded-[18px] border border-line bg-surface px-[22px] py-5";
const PANEL_TITLE = "text-[17px] font-bold text-ink";

/**
 * Account settings: Alerts, then `between` (the Look panel, which saves on its
 * own and shows even while the profile loads), then the Recreation.gov login
 * and the one Save button.
 */
export function ProfileForm({ isAdmin = false, between }: {
  /** Admins see the Recreation.gov login fields; everyone else just the explanation. */
  isAdmin?: boolean;
  between?: ReactNode;
}) {
  const { data: profile, isLoading } = useProfile();
  if (isLoading || !profile)
    return (
      <div className="space-y-3">
        <div className="flex justify-center py-8"><Spinner /></div>
        {between}
      </div>
    );
  return <ProfileFields profile={profile} isAdmin={isAdmin} between={between} />;
}

function ProfileFields({ profile, isAdmin, between }: { profile: Profile; isAdmin: boolean; between?: ReactNode }) {
  const update = useUpdateProfile();
  const telegramHelpId = useId();
  const currentPasswordHelpId = useId();
  const [email, setEmail] = useState(profile.email);
  const [telegram, setTelegram] = useState(profile.telegram_chat_id ?? "");
  const [recEmail, setRecEmail] = useState(profile.recreationgov_email ?? "");
  const [recPassword, setRecPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const emailChanged = email.trim().toLowerCase() !== profile.email.toLowerCase();
  const [showPassword, setShowPassword] = useState(false);
  const [saved, setSaved] = useState(false);

  async function onSave() {
    setSaved(false);
    const payload: ProfileUpdatePayload = {};
    if (email && emailChanged) {
      payload.email = email;
      payload.current_password = currentPassword;
    }
    if (telegram !== (profile.telegram_chat_id ?? "")) payload.telegram_chat_id = telegram;
    if (recEmail !== (profile.recreationgov_email ?? "")) payload.recreationgov_email = recEmail;
    if (recPassword) payload.recreationgov_password = recPassword;
    try {
      await update.mutateAsync(payload);
      setSaved(true);
      setRecPassword("");
      setCurrentPassword("");
    } catch {
      // error surfaced via update.isError in the UI
    }
  }

  return (
    <div className="space-y-3">
      <section className={PANEL}>
        <h2 className={PANEL_TITLE}>Alerts</h2>
        <div className="mt-3.5 space-y-3.5">
          <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {emailChanged && (
            <div>
              <Input label="Current password" type="password" autoComplete="current-password"
                aria-describedby={currentPasswordHelpId}
                value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
              <p id={currentPasswordHelpId} className="mt-1.5 text-[12.5px] leading-snug text-soft">
                Needed to change the email you sign in with.
              </p>
            </div>
          )}
          <div>
            <Input
              label="Telegram chat ID"
              inputMode="numeric"
              placeholder="e.g. 123456789"
              className="font-code"
              aria-describedby={telegramHelpId}
              value={telegram}
              onChange={(e) => setTelegram(e.target.value)}
            />
            <p id={telegramHelpId} className="mt-1.5 text-[12.5px] leading-snug text-soft">
              Message @userinfobot on Telegram and paste the number it sends you.
            </p>
          </div>
        </div>
      </section>

      {between}

      <section className={PANEL}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className={PANEL_TITLE}>Recreation.gov login</h2>
          <Badge tone="muted">Admins only</Badge>
        </div>
        <p className="mt-1.5 text-[12.5px] leading-snug text-soft">
          Only used for auto-hold, which is limited to admins today. You don't need it to get alerts.
        </p>
        {isAdmin && (
          <div className="mt-3.5 space-y-3.5">
            <Input label="Recreation.gov email" type="email" autoComplete="off" value={recEmail}
              onChange={(e) => setRecEmail(e.target.value)} />
            <Input label="Recreation.gov password" type={showPassword ? "text" : "password"} autoComplete="new-password"
              value={recPassword} onChange={(e) => setRecPassword(e.target.value)}
              placeholder="Leave blank to keep current" />
            <Toggle label="Show password" checked={showPassword} onChange={setShowPassword} />
          </div>
        )}
      </section>

      <div className="flex items-center gap-3 pt-2">
        <Button onClick={onSave} disabled={update.isPending}>
          {update.isPending ? "Saving…" : "Save"}
        </Button>
        {saved && <span className="text-sm text-good">Saved</span>}
        {update.isError && (
          <span role="alert" className="text-sm text-warn">
            {update.error instanceof ApiError && update.error.status < 500 ? update.error.message : "Save failed"}
          </span>
        )}
      </div>
    </div>
  );
}
