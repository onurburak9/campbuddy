import { Link } from "react-router-dom";
import { buttonClasses } from "../ui/Button";
import { DASHBOARD_PATH } from "../../lib/scanRoutes";

/** Shown in the detail area when the URL's scan doesn't exist, isn't a number, or couldn't be loaded. */
export function ScanNotFound({ message = "Scan not found" }: { message?: string }) {
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
      <h1 className="text-2xl font-[780] tracking-[-0.02em] text-ink">{message}</h1>
      <p className="text-sm text-soft">It may have been deleted, or the link may be wrong.</p>
      <Link to={DASHBOARD_PATH} className={buttonClasses({ variant: "chip", size: "sm", className: "mt-2" })}>
        ← Back to your scans
      </Link>
    </section>
  );
}
