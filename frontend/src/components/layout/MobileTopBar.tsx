import { useAuth } from "../../contexts/AuthContext";
import { FeedbackWidget } from "../feedback/FeedbackWidget";
import { Button } from "../ui/Button";
import { MenuIcon } from "../ui/icons";

interface Props {
  title: string;
  onOpenSidebar?: () => void;
  onBack?: () => void;
  onNewScan?: () => void;
}

/** The phone's top bar, in the menu bar's colors: on phones it stands in for the rail. */
export function MobileTopBar({ title, onOpenSidebar, onBack, onNewScan }: Props) {
  const { user } = useAuth();
  const atLimit = !!user && user.scans_used >= user.scan_limit;
  const railButton =
    "rounded-lg transition-colors hover:bg-rail-on focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

  return (
    <header className="flex h-12 items-center justify-between bg-rail px-3 text-rail-ink-on md:hidden">
      <div className="flex items-center gap-2">
        {onBack ? (
          <>
            <button
              aria-label="Back to scans"
              onClick={onBack}
              className={`flex items-center gap-1 px-1.5 py-1 text-sm font-semibold ${railButton}`}
            >
              <span aria-hidden>←</span> {title}
            </button>
            <FeedbackWidget className="flex h-8 w-8" />
          </>
        ) : (
          <>
            {onOpenSidebar && (
              <button
                aria-label="Open menu"
                onClick={onOpenSidebar}
                className={`flex h-8 w-8 items-center justify-center text-rail-ink hover:text-rail-ink-on ${railButton}`}
              >
                <MenuIcon className="h-5 w-5" />
              </button>
            )}
            <h1 className="text-sm font-bold">{title}</h1>
            <FeedbackWidget className="flex h-8 w-8" />
            {user && (
              <span className="font-code text-xs text-rail-ink">
                {user.scans_used}/{user.scan_limit}
              </span>
            )}
          </>
        )}
      </div>
      {onNewScan && (
        <Button
          size="sm"
          aria-label="New scan"
          onClick={onNewScan}
          disabled={atLimit}
          title={atLimit ? `Scan limit reached (${user?.scan_limit})` : "New scan"}
        >
          + New
        </Button>
      )}
    </header>
  );
}
