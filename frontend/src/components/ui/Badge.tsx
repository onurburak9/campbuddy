import { cn } from "../../lib/cn";

/**
 * A status chip with a dot. The word carries the meaning; the color backs it up.
 * - good: watching, open now, available
 * - info: notified, admin
 * - warn: check failed, cart failed
 * - muted: paused, gone, and plain labels
 */
export type BadgeTone = "good" | "info" | "warn" | "muted";

const tones: Record<BadgeTone, string> = {
  good: "bg-good-bg text-good",
  info: "bg-info-bg text-info",
  warn: "bg-warn-bg text-warn",
  muted: "bg-muted-bg text-soft",
};

const sizes = {
  sm: "gap-1.5 px-2.5 py-1 text-xs",
  md: "gap-2 px-3 py-1 text-sm",
};

export function Badge({
  tone,
  size = "sm",
  dot = true,
  live = false,
  children,
}: {
  tone: BadgeTone;
  size?: keyof typeof sizes;
  /** Leave the dot off for plain labels, like an id. */
  dot?: boolean;
  /** A soft pulse on the dot, for something running right now ("Watching"). */
  live?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full font-display font-[650]", sizes[size], tones[tone])}>
      {dot && (
        <span
          aria-hidden
          data-testid="badge-dot"
          className={cn("h-[7px] w-[7px] shrink-0 rounded-full bg-current", live && "motion-safe:animate-pulse-ring")}
        />
      )}
      {children}
    </span>
  );
}
