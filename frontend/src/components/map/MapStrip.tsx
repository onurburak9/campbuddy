import type { ReactNode } from "react";
import type { PinTone } from "../../lib/groupPins";
import { ExternalIcon } from "../ui/icons";
import { PinDot } from "./Pin";

/** The line under a map: what's selected, where it is on Google Maps, and what you can do with it. */
export function MapStrip({ title, text, mapsUrl, children }: {
  title: string; text: string; mapsUrl?: string; children?: ReactNode;
}) {
  return (
    <div className="flex min-h-[64px] flex-col gap-2 rounded-xl bg-muted-bg px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="min-w-0 text-sm">
        <div role="status">
          <p className="font-bold text-ink">{title}</p>
          {text && <p className="text-soft">{text}</p>}
        </div>
        {mapsUrl && (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${title} on Google Maps (opens in a new tab)`}
            className="inline-flex items-center gap-1 text-[13px] text-good underline"
          >
            Google Maps <ExternalIcon className="h-3 w-3" />
          </a>
        )}
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </div>
  );
}

export function MapKey({ items }: { items: { tone: PinTone; text?: string; label: string }[] }) {
  return (
    <ul aria-label="Map key" className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-soft">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5"><PinDot tone={i.tone} text={i.text} />{i.label}</li>
      ))}
    </ul>
  );
}
