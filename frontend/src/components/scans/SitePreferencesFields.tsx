import { ChoiceChip } from "../ui/ChoiceChip";
import { SITE_PREFERENCE_OPTIONS } from "../../lib/sitePreferences";
import type { SitePreference, SitePreferences } from "../../types";

/** Two rows of chips: what the camper would like, then which of those are must-haves. */
export function SitePreferencesFields({ value, onChange }: {
  value: SitePreferences;
  onChange: (next: SitePreferences) => void;
}) {
  const picked = SITE_PREFERENCE_OPTIONS.filter((o) => value[o.value]);

  function toggleLike(key: SitePreference) {
    const { [key]: current, ...rest } = value;
    onChange(current ? rest : { ...rest, [key]: "nice" });
  }

  return (
    <div className="space-y-5">
      <div>
        <span className="mb-1.5 block text-[13px] font-[650] text-ink">What would you like at the site?</span>
        <div role="group" aria-label="What would you like at the site?" className="flex flex-wrap gap-1.5">
          {SITE_PREFERENCE_OPTIONS.map((o) => (
            <ChoiceChip key={o.value} selected={!!value[o.value]} onClick={() => toggleLike(o.value)}>
              {o.label}
            </ChoiceChip>
          ))}
        </div>
        <p className="mt-1.5 text-[12.5px] text-soft">
          Some sites don't list all of this. You'll still get the alert, it just won't mention that detail.
        </p>
      </div>
      {picked.length > 0 && (
        <div>
          <span className="mb-1.5 block text-[13px] font-[650] text-ink">Which of these are must-haves? (optional)</span>
          <div role="group" aria-label="Which of these are must-haves? (optional)" className="flex flex-wrap gap-1.5">
            {picked.map((o) => {
              const must = value[o.value] === "must";
              return (
                <ChoiceChip
                  key={o.value}
                  selected={must}
                  onClick={() => onChange({ ...value, [o.value]: must ? "nice" : "must" })}
                >
                  {o.label}
                </ChoiceChip>
              );
            })}
          </div>
          <p className="mt-1.5 text-[12.5px] text-soft">
            A site that says it doesn't have one is still sent, just listed last. If it doesn't say, check before you book.
          </p>
        </div>
      )}
    </div>
  );
}
