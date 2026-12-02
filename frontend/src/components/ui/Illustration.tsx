import { useCurrentMode } from "../../contexts/ModeContext";
import { ILLUSTRATION_DIR, illustrationFile, illustrationSpec, type IllustrationName } from "./illustrationSet";

interface IllustrationProps {
  name: IllustrationName;
  /** Leave empty (the default) when the picture is decorative. */
  alt?: string;
  /** Display width in CSS pixels; height follows the image's proportions. Defaults to its 1× size. */
  width?: number;
  className?: string;
  /** Above-the-fold pictures can load eagerly. */
  loading?: "lazy" | "eager";
}

/**
 * One of the rendered low-poly illustrations (public/illustrations/), lit for
 * the current mode: day and night are separate renders, never a CSS filter.
 * WebP with a PNG fallback, at 1× and 2×. Width and height are always set, so
 * the page doesn't shift while it loads. Regenerate with `npm run render:illustrations`.
 */
export function Illustration({ name, alt = "", width, className, loading = "lazy" }: IllustrationProps) {
  const mode = useCurrentMode();
  const spec = illustrationSpec(name);
  const w = width ?? spec.width;
  const h = Math.round((w * spec.height) / spec.width);
  const file = (scale: 1 | 2, ext: "webp" | "png") => `${ILLUSTRATION_DIR}/${illustrationFile(name, mode, scale, ext)}`;
  const decorative = alt === "";
  // The same <img> changes its src on a mode switch, so the old picture stays
  // up until the new one has loaded and the slot never blinks empty.
  return (
    <picture>
      <source type="image/webp" srcSet={`${file(1, "webp")} 1x, ${file(2, "webp")} 2x`} />
      <img
        src={file(1, "png")}
        srcSet={`${file(1, "png")} 1x, ${file(2, "png")} 2x`}
        width={w}
        height={h}
        alt={alt}
        aria-hidden={decorative ? true : undefined}
        loading={loading}
        decoding="async"
        draggable={false}
        className={className}
      />
    </picture>
  );
}
