import type { ReactNode } from "react";
import { Illustration } from "./Illustration";
import type { IllustrationName } from "./illustrationSet";

interface IllustratedEmptyProps {
  /** The page's rendered scene. Leave it out for a state that shouldn't get a picture, such as a load error. */
  scene?: IllustrationName;
  /** Display width of the scene in CSS pixels. */
  width?: number;
  title: string;
  /** The page's main heading (h1), or a heading inside a tab (h2, the default). */
  as?: "h1" | "h2";
  /** One line under the heading. */
  children: ReactNode;
  /** An optional chip or link under the line. */
  action?: ReactNode;
}

/**
 * An empty or not-found state: the page's scene, a heading, one line and an
 * optional action, centred. The picture is decorative; the words carry the meaning.
 */
export function IllustratedEmpty({ scene, width, title, as: Heading = "h2", children, action }: IllustratedEmptyProps) {
  return (
    <div className="flex flex-col items-center px-6 py-8 text-center">
      {scene && <Illustration name={scene} width={width} className="h-auto max-w-full select-none" />}
      <Heading className="mb-1.5 mt-3.5 text-[26px] font-[780] leading-tight tracking-[-0.03em] text-ink md:text-[28px]">{title}</Heading>
      <p className="mb-[18px] max-w-[36ch] text-soft">{children}</p>
      {action}
    </div>
  );
}
