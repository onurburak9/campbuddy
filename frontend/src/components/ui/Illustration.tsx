import { ILLUSTRATION_DIR, illustrationSpec, type IllustrationName } from "./illustrationSet";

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
 * One of the rendered low-poly illustrations (public/illustrations/), as WebP
 * with a PNG fallback, at 1× and 2×. Width and height are always set, so the
 * page doesn't shift while it loads. Regenerate with `npm run render:illustrations`.
 */
export function Illustration({ name, alt = "", width, className, loading = "lazy" }: IllustrationProps) {
  const spec = illustrationSpec(name);
  const w = width ?? spec.width;
  const h = Math.round((w * spec.height) / spec.width);
  const base = `${ILLUSTRATION_DIR}/${name}`;
  const decorative = alt === "";
  return (
    <picture>
      <source type="image/webp" srcSet={`${base}.webp 1x, ${base}@2x.webp 2x`} />
      <img
        src={`${base}.png`}
        srcSet={`${base}.png 1x, ${base}@2x.png 2x`}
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
