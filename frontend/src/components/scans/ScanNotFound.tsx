import { Link } from "react-router-dom";
import { buttonClasses } from "../ui/Button";
import { IllustratedEmpty } from "../ui/IllustratedEmpty";
import { DASHBOARD_PATH } from "../../lib/scanRoutes";

/**
 * Shown in the detail area when the URL's scan doesn't exist or isn't a number:
 * the hare looking into the woods for it. When the scan couldn't be loaded for
 * another reason (`error`), it says so plainly, with no picture.
 */
export function ScanNotFound({ error = false }: { error?: boolean }) {
  const back = (
    <Link to={DASHBOARD_PATH} className={buttonClasses({ variant: "chip", size: "sm" })}>
      ← Back to your scans
    </Link>
  );
  return (
    <section className="flex flex-1 flex-col items-center justify-center">
      {error ? (
        <IllustratedEmpty as="h1" title="Couldn't load this scan" action={back}>
          Something went wrong loading it. Try again in a moment.
        </IllustratedEmpty>
      ) : (
        <IllustratedEmpty as="h1" scene="notfound" width={250} title="This scan wandered off." action={back}>
          It may have been deleted, or the link is off.
        </IllustratedEmpty>
      )}
    </section>
  );
}
