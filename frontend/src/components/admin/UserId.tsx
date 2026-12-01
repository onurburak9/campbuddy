/**
 * A user's id, "#12". Emails are masked, so this is how admins tell two
 * people apart; clicking it shows that user's scans.
 */
export function UserId({ id, onClick }: { id: number; onClick?: (id: number) => void }) {
  if (!onClick) return <span className="font-code text-[13px] text-soft">#{id}</span>;
  return (
    <button
      type="button"
      onClick={() => onClick(id)}
      aria-label={`Show scans for user #${id}`}
      title={`Show scans for user #${id}`}
      className="rounded-full font-code text-[13px] text-soft underline decoration-line-strong underline-offset-2 hover:text-ink hover:decoration-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      #{id}
    </button>
  );
}
