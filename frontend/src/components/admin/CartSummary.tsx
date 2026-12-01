import type { AdminCartSummary } from "../../types";

// The reason codes from the cart_add log events (docs/agents/debugging-with-grafana.md), in plain words.
const REASONS: Record<string, string> = {
  button_disabled: "already held or not bookable",
  no_redirect: "didn't reach checkout",
  login_failed: "Recreation.gov sign-in failed",
  no_credentials: "no saved Recreation.gov login",
  sidecar_unavailable: "browser service down",
  sidecar_error: "browser service error",
  sidecar_timeout: "browser service timed out",
  over_cap: "over the per-run limit",
  unknown: "unknown",
};

export function reasonLabel(reason: string): string {
  return REASONS[reason] ?? reason.replace(/_/g, " ");
}

/**
 * Auto-hold outcomes: in cart, failed (with why), and not tried. Why a site
 * wasn't tried (over the limit, service down, no login) is only in the logs.
 */
export function CartSummary({ summary, title }: { summary: AdminCartSummary; title: string }) {
  const parts = [
    `${summary.added} in cart`,
    `${summary.failed} failed`,
    `${summary.not_tried} not tried`,
  ];
  return (
    <div>
      <p className="text-sm text-ink">
        <span className="font-bold">{title}</span>{" "}
        <span className="font-code text-[13px] text-soft">{parts.join(" · ")}</span>
      </p>
      {summary.reasons.length > 0 && (
        <p className="mt-0.5 text-[12.5px] text-soft">
          Failed: {summary.reasons.map((r) => `${reasonLabel(r.reason)} (${r.count})`).join(", ")}
        </p>
      )}
    </div>
  );
}
