import { type ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

/**
 * - primary: the campfire button. One per screen, for the main thing to do there.
 * - chip: a quieter, outlined frosted button for everything else.
 * - ghost: plain text, for cancel and other minor actions.
 * - danger: outlined, for destructive actions such as delete.
 * - secondary: an older name for chip.
 */
export type ButtonVariant = "primary" | "chip" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent shadow-accent hover:brightness-95",
  chip: "border-[1.5px] border-chipline bg-chip text-ink backdrop-blur-[6px] hover:border-line-strong",
  secondary: "border-[1.5px] border-chipline bg-chip text-ink backdrop-blur-[6px] hover:border-line-strong",
  ghost: "bg-transparent text-soft hover:bg-muted-bg hover:text-ink",
  danger: "border-[1.5px] border-current bg-transparent text-warn hover:bg-warn-bg",
};

const sizes: Record<ButtonSize, string> = {
  sm: "gap-1.5 px-[13px] py-1.5 text-[13px]",
  md: "gap-[7px] px-[18px] py-2.5 text-sm",
};

/**
 * The classes of a button, for links that should look like one (a primary
 * action that goes to another page, like "Book on Recreation.gov").
 */
export function buttonClasses({
  variant = "primary",
  size = "md",
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  return cn(
    "inline-flex items-center justify-center whitespace-nowrap rounded-full font-display font-bold transition",
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
    "disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:hover:brightness-100",
    sizes[size],
    variants[variant],
    className
  );
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant = "primary", size = "md", className, ...rest }: Props) {
  return <button className={buttonClasses({ variant, size, className })} {...rest} />;
}
