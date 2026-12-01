import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { feedback } from "../../api/feedback";
import { Button } from "../ui/Button";
import { fieldClasses } from "../ui/Input";
import { cn } from "../../lib/cn";

type Status = "idle" | "submitting" | "success" | "error";

function FeedbackIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

export function FeedbackWidget({ className = "flex h-8 w-8" }: { className?: string }) {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const trigger = useRef<HTMLButtonElement>(null);

  const close = () => {
    setOpen(false);
    setMessage("");
    setStatus("idle");
    trigger.current?.focus();
  };

  const submit = async () => {
    if (!message.trim()) return;
    setStatus("submitting");
    try {
      await feedback.submit(location.pathname, message.trim());
      setStatus("success");
      setTimeout(close, 2000);
    } catch {
      setStatus("error");
    }
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label="Send feedback"
        title="Send feedback"
        onClick={() => setOpen(true)}
        className={cn(
          // It sits on the menu bar's colors (the rail, or the phone's top bar).
          "items-center justify-center rounded-xl text-rail-mark transition-colors hover:bg-rail-on",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
          className
        )}
      >
        <FeedbackIcon className="h-5 w-5" />
      </button>
      {open && (
        <FeedbackDialog
          message={message}
          status={status}
          onMessage={setMessage}
          onSubmit={submit}
          onClose={close}
        />
      )}
    </>
  );
}

/**
 * Rendered into <body> through a portal. The button sits in the sidebar, which
 * slides with a CSS transform, and a transformed ancestor would trap a
 * `position: fixed` dialog inside the 64px rail.
 */
function FeedbackDialog({
  message,
  status,
  onMessage,
  onSubmit,
  onClose,
}: {
  message: string;
  status: Status;
  onMessage: (m: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const busy = status === "submitting";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 font-display">
      <div
        data-testid="feedback-backdrop"
        aria-hidden
        className="absolute inset-0 bg-black/40"
        onClick={busy ? undefined : onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full max-w-md rounded-[18px] border border-line bg-surface p-5 text-ink shadow-xl"
      >
        <h2 id={titleId} className="mb-3 text-lg font-bold tracking-[-0.01em]">
          Send feedback
        </h2>
        {status === "success" ? (
          <p className="text-sm text-good">Thanks, it's filed.</p>
        ) : (
          <>
            <textarea
              value={message}
              onChange={(e) => onMessage(e.target.value)}
              rows={4}
              autoFocus
              aria-label="Your feedback"
              placeholder="What's going on?"
              disabled={busy}
              className={cn(fieldClasses, "resize-y")}
            />
            <p className="mt-2 text-[12.5px] leading-snug text-soft">
              Posted to our public GitHub issue tracker without your email. Please don’t include personal details.
            </p>
            {status === "error" && <p className="mt-2 text-sm text-warn">Couldn't send feedback, try again.</p>}
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={onClose} disabled={busy}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={onSubmit} disabled={busy || !message.trim()}>
                {busy ? "Sending…" : "Send"}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
