import { useScans } from "../../hooks/useScans";
import { useAuth } from "../../contexts/AuthContext";
import { ScanListItem } from "./ScanListItem";
import { EmptyState } from "./EmptyState";
import { Button } from "../ui/Button";
import { Spinner } from "../ui/Spinner";

/** The scan list: a white (by day) or dark (at night) column between the menu bar and the page. */
export function ScanListPanel({ selectedScanId, onSelect, onNewScan }: {
  selectedScanId: number | null;
  onSelect: (id: number) => void;
  onNewScan: () => void;
}) {
  const { data: scans, isLoading } = useScans();
  const { user } = useAuth();
  const atLimit = !!user && user.scans_used >= user.scan_limit;

  return (
    <aside className="flex w-full flex-col border-r border-line bg-listbg md:w-[280px]">
      <header className="hidden flex-col px-3.5 pb-2 pt-[18px] md:flex">
        <div className="flex items-center justify-between gap-2">
          <h2 data-tour="scans-list" className="text-lg font-bold text-ink">Scans</h2>
          <Button
            size="sm"
            data-tour="new-scan-button"
            aria-label="New scan"
            onClick={onNewScan}
            disabled={atLimit}
            title={atLimit ? `Scan limit reached (${user?.scan_limit})` : "New scan"}
          >
            + New
          </Button>
        </div>
        {user && (
          <p className="mt-0.5 text-[12.5px] text-soft">
            {user.scans_used} of {user.scan_limit} used
          </p>
        )}
      </header>
      <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto px-3.5 pb-3.5 pt-3 md:pt-1">
        {isLoading ? (
          <div className="flex flex-1 items-center justify-center"><Spinner /></div>
        ) : !scans || scans.length === 0 ? (
          <EmptyState onNewScan={onNewScan} disabled={atLimit} />
        ) : (
          scans.map((scan) => (
            <ScanListItem
              key={scan.id}
              scan={scan}
              selected={scan.id === selectedScanId}
              onClick={() => onSelect(scan.id)}
            />
          ))
        )}
      </div>
    </aside>
  );
}
