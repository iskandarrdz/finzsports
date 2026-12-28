import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  User, Mail, Phone, Lock, Save, Pencil, X, Home, AtSign,
  CalendarDays, Star, Flame, Trophy, ShieldCheck, Eye, EyeOff, Wallet, Users,
} from "lucide-react";
import { apiFetch } from "../../api";
import { MatchPreferences } from "../../components/MatchPreferences";
import { useConfirm } from "../../components/ConfirmDialog";
import { t, locale } from "../../i18n";
import { Avatar, Panel, PageHeader, Notice, Meter, saveUser, titleCase, useCurrentUser, money, btn, inputCls } from "../../components/brand";

type Summary = {
  user: { points: number; memberSince: string; tier: string; nextTier: string | null; pointsToNextTier: number; tierProgress: number };
  stats: { upcomingBookings: number; hoursPlayed: number; sessionsPlayed: number; totalSpent: number; matchesPlayed: number; activeVouchers: number };
};

type Form = { userFullName: string; username: string; userEmail: string; userPhone: string; residentUnit: string };

export default function Profile() {
  const user = useCurrentUser();
  const [confirm, confirmDialog] = useConfirm();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Form>({ userFullName: "", username: "", userEmail: "", userPhone: "", residentUnit: "" });
  const [pw, setPw] = useState({ password: "", confirmPassword: "" });
  const [showPw, setShowPw] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [pwStatus, setPwStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch("/dashboard").then((r) => r.json()).then((d) => d.success && setSummary(d)).catch(() => {});
  }, []);

  const startEdit = () => {
    if (!user) return;
    setForm({
      userFullName: user.userFullName || "",
      username: user.username || "",
      userEmail: user.userEmail || "",
      userPhone: user.userPhone || "",
      residentUnit: user.residentUnit || "",
    });
    setStatus(null);
    setEditing(true);
  };

  const send = async (body: Record<string, string>) => {
    const res = await apiFetch("/profile", { method: "PUT", body: JSON.stringify(body) });
    const data = await res.json();
    if (data.success) {
      saveUser(data.user);
      return { ok: true, message: data.message as string };
    }
    const firstError = data.errors ? (Object.values(data.errors)[0] as string[])[0] : null;
    return { ok: false, message: firstError || data.message || t("Update failed.") };
  };

  const saveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirm({
      title: t("Save profile changes?"),
      message: <p>{t("Your name, username, email, phone and unit will be updated.")}</p>,
      confirmText: t("Save Changes"),
    });
    if (!ok) return;
    setSaving(true);
    try {
      const r = await send({ ...form });
      setStatus({ type: r.ok ? "success" : "error", message: r.ok ? (r.message === "Profile updated successfully" ? t("Profile updated.") : r.message) : r.message });
      if (r.ok) setEditing(false);
    } catch {
      setStatus({ type: "error", message: t("Failed to connect to the server.") });
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwStatus(null);
    if (pw.password.length < 6) return setPwStatus({ type: "error", message: t("Password must be at least 6 characters.") });
    if (pw.password !== pw.confirmPassword) return setPwStatus({ type: "error", message: t("New passwords do not match.") });
    if (!user) return;

    // Double confirmation: changing the password can lock you out if you forget it
    const ok = await confirm([
      { title: t("Change your password?"), message: <p>{t("You'll use the new password the next time you log in.")}</p>, confirmText: t("Continue") },
      { title: t("Are you sure?"), message: <p>{t("Make sure you've noted down the new password before continuing.")}</p>, confirmText: t("Change Password"), tone: "danger" },
    ]);
    if (!ok) return;
    setSaving(true);
    try {
      const r = await send({
        userFullName: user.userFullName, username: user.username, userEmail: user.userEmail,
        userPhone: user.userPhone || "", residentUnit: user.residentUnit || "", password: pw.password,
      });
      setPwStatus({ type: r.ok ? "success" : "error", message: r.ok ? t("Password changed.") : r.message });
      if (r.ok) setPw({ password: "", confirmPassword: "" });
    } catch {
      setPwStatus({ type: "error", message: t("Failed to connect to the server.") });
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  const info = [
    { label: t("Full name"), value: titleCase(user.userFullName), icon: User },
    { label: t("Username"), value: `@${user.username}`, icon: AtSign },
    { label: t("Email"), value: user.userEmail, icon: Mail },
    { label: t("Phone"), value: user.userPhone, icon: Phone },
    { label: t("Resident unit"), value: user.residentUnit, icon: Home },
    { label: t("Member since"), value: summary?.user.memberSince ?? (user.dateAdded ? new Date(user.dateAdded).toLocaleDateString(locale(), { month: "short", year: "numeric" }) : null), icon: CalendarDays },
  ];

  const Alert = ({ s }: { s: { type: "success" | "error"; message: string } | null }) => s && <Notice tone={s.type}>{s.message}</Notice>;

  return (
    <div className="space-y-6">
      <PageHeader title={t("My Profile")} />

      {/* Profile card */}
      <section className="surface-3d rounded-3xl overflow-hidden bg-white">
        <div className="h-32 md:h-40 bg-speed hero-3d !rounded-none" />
        {/* Only the avatar overlaps the banner; name and actions sit on white below it */}
        <div className="px-6 md:px-8 pb-6 flex flex-col md:flex-row md:items-start gap-4 md:gap-5">
          <Avatar name={user.userFullName} size="xl" className="-mt-14 relative z-10 ring-4 ring-[var(--d3-top)]" />
          <div className="flex-1 min-w-0 md:pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-3xl font-bold uppercase italic text-brand-dark leading-tight">{titleCase(user.userFullName)}</h3>
              {summary && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brand-dark chip-3d text-white text-xs font-bold uppercase tracking-wide">
                  <Trophy size={12} className="text-amber-400" /> {t(summary.user.tier)}
                </span>
              )}
              {user.userRole === "Admin" && <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brand-primary text-white text-xs font-bold uppercase"><ShieldCheck size={12} /> {t("Staff")}</span>}
            </div>
            <p className="text-slate-500">@{user.username}</p>
          </div>
          {!editing && (
            <button onClick={startEdit} className={`${btn.primary} md:mt-4 self-start shrink-0`}><Pencil size={16} /> {t("Edit Profile")}</button>
          )}
        </div>

        {/* Quick stats */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 p-4 pt-0">
          {[
            { label: t("Points"), value: (summary?.user.points ?? user.rewardPoints ?? 0).toLocaleString(), icon: Star },
            { label: t("Hours played"), value: summary?.stats.hoursPlayed ?? "–", icon: Flame },
            { label: t("Matches"), value: summary?.stats.matchesPlayed ?? "–", icon: Users },
            { label: t("Total spent"), value: summary ? money(summary.stats.totalSpent) : "–", icon: Wallet },
          ].map((s) => (
            <div key={s.label} className="min-w-0 px-4 py-3 rounded-2xl bg-slate-100 inset-3d flex items-center gap-3">
              <span className="hidden sm:flex w-10 h-10 rounded-xl bg-brand-primary text-white chip-3d items-center justify-center shrink-0"><s.icon size={18} /></span>
              <div className="min-w-0">
                <p className="font-display text-2xl font-bold text-brand-dark leading-none num-3d">{s.value}</p>
                <p className="text-[11px] sm:text-xs uppercase sm:tracking-wider text-slate-500 mt-1">{s.label}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
        {/* Personal info: view or edit */}
        <Panel title={t("Personal Information")} icon={User}
          action={editing ? <button onClick={() => setEditing(false)} className="text-sm text-slate-500 hover:text-slate-800 flex items-center gap-1"><X size={14} /> {t("Cancel")}</button>
            : <button onClick={startEdit} className="text-sm font-semibold text-brand-primary flex items-center gap-1"><Pencil size={14} /> {t("Edit")}</button>}>
          {!editing ? (
            <div className="space-y-4">
              <Alert s={status} />
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
                {info.map((f) => (
                  <div key={f.label} className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 inset-3d text-slate-500 flex items-center justify-center shrink-0"><f.icon size={16} /></div>
                    <div className="min-w-0">
                      <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">{f.label}</dt>
                      <dd className={`text-sm mt-0.5 [overflow-wrap:anywhere] ${f.value ? "font-medium text-slate-800" : "text-slate-400 italic"}`}>{f.value || t("Not set")}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            </div>
          ) : (
            <form onSubmit={saveDetails} className="space-y-5">
              <Alert s={status} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label={t("Full name")} icon={User}>
                  <input required value={form.userFullName} onChange={(e) => setForm({ ...form, userFullName: e.target.value })} className={`${inputCls} pl-10`} />
                </Field>
                <Field label={t("Username")} icon={AtSign}>
                  <input required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className={`${inputCls} pl-10`} />
                </Field>
                <Field label={t("Email")} icon={Mail}>
                  <input required type="email" value={form.userEmail} onChange={(e) => setForm({ ...form, userEmail: e.target.value })} className={`${inputCls} pl-10`} />
                </Field>
                <Field label={t("Phone")} icon={Phone}>
                  <input type="tel" value={form.userPhone} onChange={(e) => setForm({ ...form, userPhone: e.target.value })} placeholder="+60..." className={`${inputCls} pl-10`} />
                </Field>
                <Field label={t("Resident unit")} icon={Home}>
                  <input value={form.residentUnit} onChange={(e) => setForm({ ...form, residentUnit: e.target.value })} placeholder={t("e.g. {example}", { example: "B-12-03" })} className={`${inputCls} pl-10`} />
                </Field>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditing(false)} className={btn.ghost}>{t("Cancel")}</button>
                <button type="submit" disabled={saving} className={btn.primary}><Save size={16} /> {saving ? t("Saving...") : t("Save Changes")}</button>
              </div>
            </form>
          )}
        </Panel>
        <MatchPreferences />
        </div>

        <div className="space-y-6">
          {/* Tier */}
          {summary && (
            <Panel title={t("Membership")} icon={Trophy}>
              <p className="font-display text-3xl font-bold uppercase italic text-brand-dark num-3d">{t(summary.user.tier)}</p>
              {summary.user.nextTier ? (
                <>
                  <div className="mt-3"><Meter pct={summary.user.tierProgress} track="h-2.5" /></div>
                  <p className="text-sm text-slate-500 mt-2">{t("{n} points to {tier}", { n: summary.user.pointsToNextTier.toLocaleString(), tier: t(summary.user.nextTier) })}</p>
                </>
              ) : <p className="text-sm text-slate-500 mt-1">{t("Highest tier reached.")}</p>}
              <Link to="/user/rewards" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-primary">{t("Spend points on rewards →")}</Link>
            </Panel>
          )}

          {/* Password */}
          <Panel title={t("Security")} icon={Lock}>
            <form onSubmit={changePassword} className="space-y-3">
              <Alert s={pwStatus} />
              <Field label={t("New password")} icon={Lock}>
                <input type={showPw ? "text" : "password"} value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} placeholder={t("At least 6 characters")} className={`${inputCls} pl-10 pr-10`} />
                <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-1 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-600" aria-label={t("Show password")}>
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </Field>
              <Field label={t("Confirm new password")} icon={Lock}>
                <input type={showPw ? "text" : "password"} value={pw.confirmPassword} onChange={(e) => setPw({ ...pw, confirmPassword: e.target.value })} className={`${inputCls} pl-10`} />
              </Field>
              <button type="submit" disabled={saving || !pw.password} className={`${btn.dark} w-full`}>{t("Change Password")}</button>
            </form>
          </Panel>
        </div>
      </div>
      {confirmDialog}
    </div>
  );
}

function Field({ label, icon: Icon, children }: { label: string; icon: typeof User; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">{label}</span>
      <span className="relative block">
        <Icon size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        {children}
      </span>
    </label>
  );
}
