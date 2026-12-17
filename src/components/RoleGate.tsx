"use client";
import { roleName, type Role } from "@/lib/roles";

// Shown when this browser has not logged in as the page's role. Each role
// must be logged in explicitly; the server rejects anything else.
export function RoleGate({
  role,
  needRole,
  busy,
  login,
  note,
}: {
  role: Role;
  needRole: boolean;
  busy: boolean;
  login: () => void;
  note?: string;
}) {
  return (
    <section className="panel rolegate">
      <h2>以{roleName[role]}身分登入（模擬）</h2>
      <p>
        {needRole
          ? `這個模擬帳號尚未取得${roleName[role]}權限。伺服器會拒絕其他身分的操作與資料。`
          : note ?? "登入後會建立一個獨立的模擬工作區，一小時後清除。"}
      </p>
      <button className="primary" disabled={busy} onClick={login}>
        以{roleName[role]}身分登入
      </button>
    </section>
  );
}

export function RoleBadge({ role }: { role: Role }) {
  return (
    <span className="rolebadge" data-role={role}>
      目前身分 · {roleName[role]}
    </span>
  );
}
