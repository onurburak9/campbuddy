import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";
import { DASHBOARD_PATH } from "../../lib/scanRoutes";
import { SIGNED_IN_CTA } from "./content";
import { useVisitor } from "./visitor";

/**
 * The landing page's orange button: sign up when signed out, open the
 * dashboard when signed in. While the session check is out it keeps its
 * place but stays hidden, so neither label flashes by.
 */
export function PrimaryCta({ label, className }: { label: string; className?: string }) {
  const visitor = useVisitor();
  const signedIn = visitor === "signed-in";
  return (
    <Link
      to={signedIn ? DASHBOARD_PATH : "/register"}
      className={cn(
        "lp-btn-primary rounded-full px-[22px] py-[13px] text-[15px] font-bold",
        visitor === "unknown" && "invisible",
        className,
      )}
    >
      {signedIn ? SIGNED_IN_CTA : label}
    </Link>
  );
}
