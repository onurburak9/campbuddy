import { useAdminUsers } from "../../hooks/useAdmin";
import { Spinner } from "../ui/Spinner";
import { Badge } from "../ui/Badge";
import { maskEmail } from "../../lib/format";
import { MONO, TABLE, TABLE_PANEL, TD, TH, shortDate } from "./adminTable";
import { UserId } from "./UserId";

export function AdminUsersTab({ onShowScans }: { onShowScans?: (userId: number) => void }) {
  const { data: users, isLoading, isError } = useAdminUsers();

  if (isLoading) return <div className={TABLE_PANEL}><div className="flex justify-center p-8"><Spinner /></div></div>;
  if (isError) return <div className={TABLE_PANEL}><p className="p-6 text-sm text-warn">Failed to load users.</p></div>;
  if (!users?.length) return <div className={TABLE_PANEL}><p className="p-6 text-sm text-soft">No users found.</p></div>;

  return (
    <div className={TABLE_PANEL}>
    <table className={TABLE}>
      <thead>
        <tr>
          <th className={TH}>ID</th>
          <th className={TH}>User</th>
          <th className={TH}>Role</th>
          <th className={TH}>Scans</th>
          <th className={TH}>Telegram</th>
          <th className={TH}>Joined</th>
        </tr>
      </thead>
      <tbody>
        {users.map((u) => (
          <tr key={u.id}>
            <td className={TD}><UserId id={u.id} onClick={onShowScans} /></td>
            <td className={`${TD} font-bold`}>{maskEmail(u.email)}</td>
            <td className={TD}>
              {u.is_admin ? <Badge tone="info">Admin</Badge> : <Badge tone="muted">Camper</Badge>}
            </td>
            <td className={`${TD} ${MONO}`}>{u.scans_used} / {u.scan_limit}</td>
            <td className={TD}>{u.has_telegram ? "Connected" : "—"}</td>
            <td className={`${TD} ${MONO}`}>{shortDate(u.created_at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}
