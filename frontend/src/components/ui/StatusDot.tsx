import { cn } from "../../lib/cn";

type Tone = "success" | "warning" | "error" | "neutral";
const colors: Record<Tone, string> = {
  success: "bg-good",
  warning: "bg-faint",
  error: "bg-warn",
  neutral: "bg-faint",
};

export function StatusDot({ tone, title }: { tone: Tone; title?: string }) {
  return <span title={title} className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-full", colors[tone])} />;
}
