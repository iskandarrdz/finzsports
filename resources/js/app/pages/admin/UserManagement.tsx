import { useEffect, useState } from "react";
import { Search, Users, ShieldCheck, ShieldOff, Star, Phone, Mail } from "lucide-react";
import { apiFetch } from "../../api";
import { useConfirm } from "../../components/ConfirmDialog";
import { t, tn, tr } from "../../i18n";
import { PageHeader, Panel, StatusBadge, EmptyState, Spinner, Avatar, Notice, money, titleCase, useCurrentUser, inputCls } from "../../components/brand";

type Member = { id: number; ref: string; name: string; username: string; email: string; phone: string | null; unit: string | null; role: string; points: number; bookings: number; spent: number; joined: string };

export default function UserManagement() {
  const me = useCurrentUser();
  const [confirm, confirmDialog] = useConfirm();
  const [users, setUsers] = useState<Member[] | null>(null);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = () => {
    const params = new URLSearchParams({ q, role });
    apiFetch(`/admin/users?${params}`).then((r) => r.json()).then((d) => d.success && setUsers(d.users)).catch(() => setUsers([]));
  };
  useEffect(() => { const timer = setTimeout(load, 250); return () => clearTimeout(timer); }, [q, role]);

  const changeRole = async (u: Member) => {
    const toAdmin = u.role !== "Admin";
    const ok = await confirm([
      {
        title: t(toAdmin ? "Give {name} staff access?" : "Remove staff access from {name}?", { name: titleCase(u.name) }),
        message: toAdmin
          ? <p>{t("They will be able to open the staff portal, see every member and booking, and hand over vouchers.")}</p>
          : <p>{t("They will no longer be able to open the staff portal.")}</p>,
        confirmText: t("Continue"),
      },
      { title: t("Confirm role change"), message: <p>{tr("{user} will become {role}.", { user: <strong>{u.username}</strong>, role: <strong>{t(toAdmin ? "Admin (staff)" : "Member")}</strong> })}</p>, confirmText: t("Change Role"), tone: "danger" },
    ]);
    if (!ok) return;
    const res = await apiFetch(`/admin/users/${u.id}/role`, { method: "PUT", body: JSON.stringify({ role: toAdmin ? "Admin" : "User" }) });
    const data = await res.json().catch(() => ({}));
    setMessage({ ok: !!data.success, text: data.message || t("Could not change role.") });
    load();
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("Members")} subtitle={users ? tn(users.length, "{n} account", "{n} accounts") : undefined} />

      {message && <Notice tone={message.ok ? "success" : "error"}>{message.text}</Notice>}

      <Panel bodyClassName="">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 max-w-md">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search name, username, email or phone...")} className={`${inputCls} pl-10`} />
          </div>
          <select value={role} onChange={(e) => setRole(e.target.value)} className={`${inputCls} sm:w-44`}>
            <option value="">{t("All roles")}</option>
            <option value="User">{t("Members")}</option>
            <option value="Admin">{t("Staff (Admin)")}</option>
          </select>
        </div>

        {!users ? <Spinner /> : users.length === 0 ? <EmptyState icon={Users} title={t("No accounts match your search")} /> : (
          <div className="overflow-x-auto">
            <table className="table-cards w-full text-sm md:min-w-[880px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-slate-500 bg-slate-50">
                  <th className="px-5 py-3 font-semibold">{t("Member")}</th>
                  <th className="px-5 py-3 font-semibold">{t("Contact")}</th>
                  <th className="px-5 py-3 font-semibold">{t("Unit")}</th>
                  <th className="px-5 py-3 font-semibold text-right">{t("Bookings")}</th>
                  <th className="px-5 py-3 font-semibold text-right">{t("Spent")}</th>
                  <th className="px-5 py-3 font-semibold text-right">{t("Points")}</th>
                  <th className="px-5 py-3 font-semibold">{t("Role")}</th>
                  <th className="px-5 py-3 font-semibold">{t("Joined")}</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="wide px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={u.name} size="sm" />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 md:truncate md:max-w-[220px]">{titleCase(u.name)}</p>
                          <p className="text-xs text-slate-500">@{u.username} · {u.ref}</p>
                        </div>
                      </div>
                    </td>
                    <td data-label={t("Contact")} className="wide px-5 py-3 text-slate-600">
                      <p className="flex items-center gap-1.5"><Mail size={13} className="text-slate-400" /> {u.email}</p>
                      {u.phone && <p className="flex items-center gap-1.5 text-xs text-slate-500"><Phone size={12} className="text-slate-400" /> {u.phone}</p>}
                    </td>
                    <td data-label={t("Unit")} className="px-5 py-3 text-slate-600">{u.unit || <span className="text-slate-400">–</span>}</td>
                    <td data-label={t("Bookings")} className="px-5 py-3 text-right font-medium">{u.bookings}</td>
                    <td data-label={t("Spent")} className="px-5 py-3 text-right font-medium">{money(u.spent)}</td>
                    <td data-label={t("Points")} className="px-5 py-3 text-right"><span className="inline-flex items-center gap-1 font-semibold"><Star size={12} className="text-amber-500 fill-amber-500" />{u.points.toLocaleString()}</span></td>
                    <td data-label={t("Role")} className="px-5 py-3"><StatusBadge status={u.role} label={t(u.role === "Admin" ? "Staff" : "Member")} /></td>
                    <td data-label={t("Joined")} className="px-5 py-3 text-slate-500 whitespace-nowrap">{u.joined}</td>
                    <td className="wide px-5 py-3 text-right">
                      {u.id !== me?.userID && (
                        <button onClick={() => changeRole(u)} title={t(u.role === "Admin" ? "Remove staff access" : "Make staff")}
                          className="inline-flex items-center gap-1.5 p-2 -ml-2 md:ml-0 rounded-lg text-slate-400 hover:text-brand-primary hover:bg-brand-primary/10">
                          {u.role === "Admin" ? <ShieldOff size={16} /> : <ShieldCheck size={16} />}
                          <span className="md:hidden text-xs font-semibold">{t(u.role === "Admin" ? "Remove staff access" : "Make staff")}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {confirmDialog}
    </div>
  );
}
