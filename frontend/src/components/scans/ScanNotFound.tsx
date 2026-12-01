import { Link } from "react-router-dom";
import { DASHBOARD_PATH } from "../../lib/scanRoutes";

/** Shown in the detail area when the URL's scan doesn't exist, isn't a number, or couldn't be loaded. */
export function ScanNotFound({ message = "Scan not found" }: { message?: string }) {
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-lg font-semibold text-stone-800 dark:text-[#EEE]">{message}</h1>
      <p className="text-sm text-stone-500 dark:text-[#888]">
        It may have been deleted, or the link may be wrong.
      </p>
      <Link to={DASHBOARD_PATH} className="text-sm font-medium text-forest-600 hover:underline">
        ← Back to your scans
      </Link>
    </section>
  );
}
