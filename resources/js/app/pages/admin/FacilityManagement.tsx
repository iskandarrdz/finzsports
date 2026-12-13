import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Building2, MapPin, Users, Wrench, CheckCircle2, Plus, Pencil, Trash2, Search, Archive, RotateCcw, Tags } from "lucide-react";
import { apiFetch } from "../../api";
import { useConfirm } from "../../components/ConfirmDialog";
import { PageHeader, StatusBadge, Spinner, Notice, Panel, money, sportIcon, btn, inputCls } from "../../components/brand";
import { Modal, Field, send } from "../../components/admin";
import { t, tn, tr } from "../../i18n";

type Facility = {
  id: number; ref: string; name: string; type: string; sport: string; location: string; capacity: number; description: string | null;
  status: "Available" | "Maintenance"; peakRate: number | null; offPeakRate: number | null;
  bookingsToday: number; upcomingBookings: number; totalBookings: number; revenue: number; archivedAt: string | null;
};
type CourtType = { type: string; sport: string; label: string };
type Form = { facilityName: string; facilityType: string; location: string; capacity: string; description: string };

const DEFAULT_CAPACITY: Record<string, number> = { Badminton: 4, Futsal: 12, Pickleball: 4 };

export default function FacilityManagement() {
  const [confirm, confirmDialog] = useConfirm();
  const [facilities, setFacilities] = useState<Facility[] | null>(null);
  const [archived, setArchived] = useState<Facility[]>([]);
  const [types, setTypes] = useState<CourtType[]>([]);
  const [sport, setSport] = useState("All");
  const [q, setQ] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<Facility | "new" | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const load = () => apiFetch("/admin/facilities").then((r) => r.json())
    .then((d) => { if (d.success) { setFacilities(d.facilities); setArchived(d.archived); setTypes(d.types); } })
    .catch(() => setFacilities([]));
  useEffect(() => { load(); }, []);

  const flash = (ok: boolean, text: string) => { setMessage({ ok, text }); window.scrollTo({ top: 0, behavior: "smooth" }); };

  const toggle = async (f: Facility) => {
    const toMaintenance = f.status !== "Maintenance";
    const ok = await confirm(toMaintenance ? [
      { title: t("Close {name} for maintenance?", { name: f.name }), message: <p>{t("Members won't be able to book this court until you reopen it.")}{f.upcomingBookings > 0 && <> {tr("It still has {bookings}, which will be kept.", { bookings: <strong>{tn(f.upcomingBookings, "{n} upcoming booking", "{n} upcoming bookings")}</strong> })}</>}</p>, confirmText: t("Continue") },
      { title: t("Confirm maintenance"), message: <p>{tr("{name} will show as Maintenance to all members.", { name: <strong>{f.name}</strong> })}</p>, confirmText: t("Close Court"), tone: "danger" },
    ] : { title: t("Reopen {name}?", { name: f.name }), message: <p>{t("Members will be able to book it again straight away.")}</p>, confirmText: t("Reopen Court") });
    if (!ok) return;
    const r = await send(`/admin/facilities/${f.id}/status`, "PUT", { status: toMaintenance ? "Maintenance" : "Available" });
    flash(r.ok, r.message);
    load();
  };

  const remove = async (f: Facility) => {
    if (f.upcomingBookings > 0) {
      flash(false, tn(f.upcomingBookings, "{name} still has {n} upcoming booking. Cancel it in Bookings first, or close the court for maintenance instead.", "{name} still has {n} upcoming bookings. Cancel them in Bookings first, or close the court for maintenance instead.", { name: f.name }));
      return;
    }
    const ok = await confirm([
      { title: t("Delete {name}?", { name: f.name }), message: <p>{t("It will disappear from the booking page straight away.")}{f.totalBookings > 0 && <> {tr("Its {bookings} stay in the history, and you can restore the court later from Archived courts.", { bookings: <strong>{tn(f.totalBookings, "{n} past booking", "{n} past bookings")}</strong> })}</>}</p>, confirmText: t("Continue") },
      { title: t("Are you sure?"), message: <p>{f.totalBookings > 0 ? tr("{name} is archived: hidden from members, history kept.", { name: <strong>{f.name}</strong> }) : tr("{name} has never been booked, so it is deleted permanently.", { name: <strong>{f.name}</strong> })}</p>, confirmText: t("Delete Court"), tone: "danger" },
    ]);
    if (!ok) return;
    const r = await send(`/admin/facilities/${f.id}`, "DELETE");
    flash(r.ok, r.message);
    load();
  };

  const restore = async (f: Facility) => {
    if (!(await confirm({ title: t("Restore {name}?", { name: f.name }), message: <p>{tr("It comes back in {maintenance} mode so you can check it before reopening it for members.", { maintenance: <strong>{t("Maintenance")}</strong> })}</p>, confirmText: t("Restore") }))) return;
    const r = await send(`/admin/facilities/${f.id}/restore`, "POST");
    flash(r.ok, r.message);
    load();
  };

  if (!facilities) return <Spinner />;
  const sports = ["All", ...new Set(facilities.map((f) => f.sport))];
  const s = q.trim().toLowerCase();
  const shown = facilities.filter((f) => (sport === "All" || f.sport === sport) && (!s || [f.name, f.location, f.ref, f.type].some((v) => v.toLowerCase().includes(s))));
  const open = facilities.filter((f) => f.status === "Available").length;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t("Courts")} title={t("Facilities")} subtitle={t("{open} of {total} courts open for booking", { open, total: facilities.length })}
        actions={<>
          <Link to="/admin/dashboard/pricing" className={btn.ghost}><Tags size={16} /> {t("Pricing")}</Link>
          <button onClick={() => setEditing("new")} className={btn.primary}><Plus size={18} /> {t("Add court")}</button>
        </>} />

      {message && <Notice tone={message.ok ? "success" : "error"}>{message.text}</Notice>}

      <div className="flex flex-col md:flex-row gap-3 md:items-center">
        <div className="flex gap-2 overflow-x-auto pb-1 md:pb-0">
          {sports.map((x) => (
            <button key={x} onClick={() => setSport(x)}
              className={`shrink-0 px-4 py-2 rounded-full text-sm font-semibold ${sport === x ? "bg-brand-dark text-white" : "bg-white border border-slate-200 text-slate-600"}`}>
              {t(x)} <span className="opacity-60">{x === "All" ? facilities.length : facilities.filter((f) => f.sport === x).length}</span>
            </button>
          ))}
        </div>
        <div className="relative md:ml-auto md:w-72">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search courts...")} className={`${inputCls} pl-10`} />
        </div>
      </div>

      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {shown.map((f) => {
          const Icon = sportIcon(f.sport);
          const down = f.status === "Maintenance";
          return (
            <div key={f.id} className={`relative bg-white rounded-2xl border overflow-hidden shadow-sm flex flex-col ${down ? "border-amber-200" : "border-slate-200/80"}`}>
              <div className={`h-1.5 ${down ? "bg-amber-400" : "bg-brand-primary"}`} />
              <div className="p-5 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-brand-dark text-white flex items-center justify-center shrink-0"><Icon size={20} /></div>
                    <div className="min-w-0">
                      <p className="font-display text-xl font-bold uppercase leading-tight text-brand-dark truncate" title={f.name}>{f.name}</p>
                      <p className="text-xs text-slate-500">{f.ref} · {f.type.replace("_", " ")}</p>
                    </div>
                  </div>
                  <StatusBadge status={f.status} />
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 mt-4 text-sm text-slate-600">
                  <span className="flex items-center gap-1"><MapPin size={14} className="text-slate-400" /> {f.location}</span>
                  <span className="flex items-center gap-1"><Users size={14} className="text-slate-400" /> {t("{n} players", { n: f.capacity })}</span>
                </div>
                {f.description && <p className="text-xs text-slate-500 mt-2 line-clamp-2">{f.description}</p>}

                <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                  <div className="rounded-xl bg-brand-cream py-2"><p className="font-display text-lg font-bold">{f.bookingsToday}</p><p className="text-[10px] uppercase text-slate-500">{t("Today")}</p></div>
                  <div className="rounded-xl bg-brand-cream py-2"><p className="font-display text-lg font-bold">{f.upcomingBookings}</p><p className="text-[10px] uppercase text-slate-500">{t("Upcoming")}</p></div>
                  <div className="rounded-xl bg-brand-cream py-2"><p className="font-display text-lg font-bold">{Math.round(f.revenue)}</p><p className="text-[10px] uppercase text-slate-500">{t("RM earned")}</p></div>
                </div>

                <p className="text-xs text-slate-500 mt-4">
                  {f.offPeakRate !== null ? <>{tr("From {price}", { price: <strong className="text-slate-700">{money(f.offPeakRate)}</strong> })}/{t("h")}{f.peakRate !== f.offPeakRate && f.peakRate !== null && <> · {t("peak {price}", { price: money(f.peakRate) })}</>}</> : t("No pricing set")}
                </p>

                <div className="flex-1" />
                <div className="flex items-center gap-2 mt-4 pt-4 border-t border-slate-100">
                  <button onClick={() => toggle(f)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold ${down ? "bg-brand-dark hover:bg-black text-white" : "bg-amber-50 hover:bg-amber-100 text-amber-800"}`}>
                    {down ? <><CheckCircle2 size={14} /> {t("Reopen")}</> : <><Wrench size={14} /> {t("Maintenance")}</>}
                  </button>
                  <button onClick={() => setEditing(f)} className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"><Pencil size={14} /> {t("Edit")}</button>
                  <button onClick={() => remove(f)} title={t("Delete court")} aria-label={t("Delete {name}?", { name: f.name })} className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16} /></button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {shown.length === 0 && <p className="text-center text-slate-500 flex items-center justify-center gap-2 py-8"><Building2 size={18} /> {t("No courts match.")}</p>}

      {archived.length > 0 && (
        <Panel title={t("Archived courts ({n})", { n: archived.length })} icon={Archive} bodyClassName=""
          action={<button onClick={() => setShowArchived((v) => !v)} className="text-sm font-semibold text-brand-primary hover:underline">{t(showArchived ? "Hide" : "Show")}</button>}>
          {showArchived && (
            <ul className="divide-y divide-slate-100">
              {archived.map((f) => (
                <li key={f.id} className="px-5 py-3 flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-700 truncate">{f.name}</p>
                    <p className="text-xs text-slate-500">{f.ref} · {f.type.replace("_", " ")} · {f.location} · {t("removed {date}", { date: f.archivedAt ?? "" })} · {tn(f.totalBookings, "{n} past booking", "{n} past bookings")}</p>
                  </div>
                  <button onClick={() => restore(f)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700"><RotateCcw size={14} /> {t("Restore")}</button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {editing && (
        <FacilityForm facility={editing === "new" ? null : editing} types={types} locations={[...new Set([...facilities, ...archived].map((f) => f.location))]}
          onClose={() => setEditing(null)}
          onSaved={(text) => { setEditing(null); flash(true, text); load(); }} />
      )}
      {confirmDialog}
    </div>
  );
}

function FacilityForm({ facility, types, locations, onClose, onSaved }: { facility: Facility | null; types: CourtType[]; locations: string[]; onClose: () => void; onSaved: (message: string) => void }) {
  const [form, setForm] = useState<Form>(facility
    ? { facilityName: facility.name, facilityType: facility.type, location: facility.location, capacity: String(facility.capacity), description: facility.description ?? "" }
    : { facilityName: "", facilityType: types[0]?.type ?? "Badminton", location: "", capacity: String(DEFAULT_CAPACITY[types[0]?.sport ?? "Badminton"] ?? 4), description: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Form, v: string) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: "" })); };

  const changeType = (type: string) => {
    const sport = types.find((x) => x.type === type)?.sport ?? "";
    setForm((f) => ({ ...f, facilityType: type, capacity: facility ? f.capacity : String(DEFAULT_CAPACITY[sport] ?? f.capacity) }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const body = { ...form, capacity: Number(form.capacity), description: form.description || null };
    const r = facility ? await send(`/admin/facilities/${facility.id}`, "PUT", body) : await send("/admin/facilities", "POST", body);
    setBusy(false);
    if (r.ok) onSaved(r.message);
    else { setErrors(r.errors); setError(Object.keys(r.errors).length ? "" : r.message); }
  };

  return (
    <Modal title={facility ? t("Edit {name}", { name: facility.name }) : t("Add a court")} subtitle={facility ? `${facility.ref} · ${t("changes show on the booking page straight away")}` : t("New courts open for booking immediately.")} onClose={onClose}
      footer={<>
        <button type="button" onClick={onClose} className={btn.ghost}>{t("Cancel")}</button>
        <button type="submit" form="facility-form" disabled={busy} className={btn.primary}>{busy ? t("Saving...") : facility ? t("Save changes") : t("Add court")}</button>
      </>}>
      <form id="facility-form" onSubmit={save} className="space-y-4">
        {error && <Notice tone="error">{error}</Notice>}
        <Field label={t("Court name")} error={errors.facilityName}>
          <input autoFocus required minLength={3} maxLength={80} value={form.facilityName} onChange={(e) => set("facilityName", e.target.value)} className={inputCls} placeholder={t("e.g. {example}", { example: "Badminton Court 13" })} />
        </Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t("Court type")} error={errors.facilityType} hint={t(facility && facility.upcomingBookings > 0 ? "Locked while it has upcoming bookings." : "Sets the sport and price list.")}>
            <select value={form.facilityType} onChange={(e) => changeType(e.target.value)} disabled={!!facility && facility.upcomingBookings > 0} className={inputCls}>
              {types.map((ct) => <option key={ct.type} value={ct.type}>{t(ct.label)}</option>)}
            </select>
          </Field>
          <Field label={t("Max players")} error={errors.capacity}>
            <input type="number" required min={1} max={50} value={form.capacity} onChange={(e) => set("capacity", e.target.value)} className={inputCls} />
          </Field>
        </div>
        <Field label={t("Location")} error={errors.location}>
          <input required maxLength={80} value={form.location} onChange={(e) => set("location", e.target.value)} className={inputCls} placeholder={t("e.g. {example}", { example: "Block B" })} list="facility-locations" />
          <datalist id="facility-locations">{locations.map((l) => <option key={l} value={l} />)}</datalist>
        </Field>
        <Field label={t("Notes (optional)")} error={errors.description} hint={t("Surface, lighting, equipment... up to 300 characters.")}>
          <textarea rows={3} maxLength={300} value={form.description} onChange={(e) => set("description", e.target.value)} className={inputCls} />
        </Field>
      </form>
    </Modal>
  );
}
