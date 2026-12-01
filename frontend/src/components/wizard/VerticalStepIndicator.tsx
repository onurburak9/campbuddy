import { cn } from "../../lib/cn";

/**
 * The wizard's steps as a trail: dots joined by a dashed line. Done steps are
 * good green, the current one is campfire, the rest are open rings.
 */
export function VerticalStepIndicator({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol aria-label="Steps" className="relative">
      {steps.map((label, i) => {
        const state = i < current ? "done" : i === current ? "current" : "todo";
        return (
          <li
            key={label}
            aria-current={state === "current" ? "step" : undefined}
            className={cn(
              "relative pb-[26px] pl-[30px] text-sm font-semibold last:pb-0",
              state === "todo" ? "text-soft" : "text-ink",
            )}
          >
            {i < steps.length - 1 && (
              <span aria-hidden className="absolute bottom-0.5 left-3 top-5 border-l-2 border-dashed border-line-strong" />
            )}
            <span
              aria-hidden
              className={cn(
                "absolute left-1.5 top-1 h-3 w-3 rounded-full border-2",
                state === "done" && "border-good bg-good",
                state === "current" && "border-accent bg-accent shadow-[0_0_0_4px_var(--accent-glow)]",
                state === "todo" && "border-line-strong bg-page",
              )}
            />
            {label}
            {state === "done" && <span className="sr-only"> (done)</span>}
          </li>
        );
      })}
    </ol>
  );
}
