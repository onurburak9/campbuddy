/**
 * Two thin topographic contour lines between landing sections (divider C in
 * docs/design/app-mockups.html). The stroke is the --ink token, so the lines
 * follow day and night. Decorative only.
 */
export function ContourDivider() {
  return (
    <svg
      data-testid="contour-divider"
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 1200 40"
      preserveAspectRatio="none"
      className="block h-[34px] w-full"
      fill="none"
      stroke="var(--ink)"
      strokeWidth={1.5}
    >
      {/* non-scaling-stroke keeps the lines 1.5px when a phone squeezes the width. */}
      <path d="M0 14 C200 2 360 28 600 16 S1000 4 1200 18" strokeOpacity={0.18} vectorEffect="non-scaling-stroke" />
      <path d="M0 26 C220 14 380 38 620 26 S1010 14 1200 28" strokeOpacity={0.12} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
