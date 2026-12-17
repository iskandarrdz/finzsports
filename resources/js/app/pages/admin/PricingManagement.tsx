import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Check, X } from "lucide-react";
import { apiFetch } from "../../api";
import { useConfirm } from "../../components/ConfirmDialog";
import { PageHeader, Panel, Spinner, Notice, money, sportIcon, inputCls, pill } from "../../components/brand";
import { send } from "../../components/admin";
import { hourLabel, OPENING_HOUR, CLOSING_HOUR } from "../../time";
import { t, tr } from "../../i18n";

type Rule = { id: number; start: number; end: number; rate: number };
type Group = { group: string; rules: Rule[] };
type CourtType = { type: string; label: string; sport: string; groups: Group[] };
type Draft = { start: number; end: number; rate: string };

/** English labels: shown through t(). */
const GROUP_LABEL: Record<string, string> = {
  "Mon-Thu": "Monday – Thursday", Mon: "Monday", "Tue-Thu": "Tuesday – Thursday",
  "Fri-Sat": "Friday – Saturday", Sun: "Sunday", PH: "Public holidays",
};
const starts = Array.from({ length: CLOSING_HOUR - OPENING_HOUR }, (_, i) => OPENING_HOUR + i);
const ends = Array.from({ length: CLOSING_HOUR - OPENING_HOUR }, (_, i) => OPENING_HOUR + 1 + i);

export default function PricingManagement() {
  const [confirm, confirmDialog] = useConfirm();
  const [types, setTypes] = useState<CourtType[] | null>(null);
  const [active, setActive] = useState("");
  const [editing, setEditing] = useState<{ key: string; draft: Draft } | null>(null); // key = rule id or "new:<group>"
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => apiFetch("/admin/pricing").then((r) => r.json())
    .then((d) => { if (d.success) { setTypes(d.types); setActive((a) => a || d.types[0]?.type); } })
    .catch(() => setTypes([]));
  useEffect(() => { load(); }, []);

  if (!types) return <Spinner />;
  const current = types.find((ct) => ct.type === active) ?? types[0];
  const groupLabel = (g: string) => t(GROUP_LABEL[g] ?? g);

  const save = async (group: string, rule?: Rule) => {
    if (!editing) return;
    const { start, end, rate } = editing.draft;
    if (rate === "" || Number(rate) < 0) { setMessage({ ok: false, text: t("Enter an hourly rate of RM 0 or more.") }); return; }
    if (rule && Number(rate) !== rule.rate) {
      const ok = await confirm({ title: t("Change this rate?"), message: <p>{t(current.label)}, {groupLabel(group)}, {hourLabel(start)} – {hourLabel(end)}: {tr("{old} → {new} per hour.", { old: <strong>{money(rule.rate)}</strong>, new: <strong>{money(Number(rate))}</strong> })} {t("New bookings use it straight away; existing bookings keep their price.")}</p>, confirmText: t("Save Rate"), tone: "payment" });
      if (!ok) return;
    }
    setBusy(true);
    const r = rule
      ? await send(`/admin/pricing/${rule.id}`, "PUT", { start, end, rate: Number(rate) })
      : await send("/admin/pricing", "POST", { facilityType: current.type, dayGroup: group, start, end, rate: Number(rate) });
    setBusy(false);
    setMessage({ ok: r.ok, text: r.message });
    if (r.ok) { setEditing(null); load(); }
  };

  const remove = async (group: string, rule: Rule) => {
    const ok = await confirm({ title: t("Remove this rate?"), message: <p>{t(current.label)}, {groupLabel(group)}, {hourLabel(rule.start)} – {hourLabel(rule.end)} ({money(rule.rate)}/{t("h")}). {t("Hours it covered will use the nearest remaining band.")}</p>, confirmText: t("Remove"), tone: "danger" });
    if (!ok) return;
    const r = await send(`/admin/pricing/${rule.id}`, "DELETE");
    setMessage({ ok: r.ok, text: r.message });
    load();
  };

  const startEdit = (key: string, draft: Draft) => { setMessage(null); setEditing({ key, draft }); };
  const setDraft = (patch: Partial<Draft>) => setEditing((e) => e && { ...e, draft: { ...e.draft, ...patch } });

  const editorRow = (group: string, rule?: Rule) => editing && (
    <tr className="bg-slate-100 inset-3d">
      <td className="pl-4 sm:pl-5 pr-1 py-2">
        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
          <select value={editing.draft.start} onChange={(e) => setDraft({ start: Number(e.target.value) })} className={`${inputCls} !py-1.5 !px-2 sm:!px-3.5 !w-[5.75rem] sm:!w-32`}>
            {starts.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
          </select>
          <span className="hidden sm:inline text-slate-400">–</span>
          <select value={editing.draft.end} onChange={(e) => setDraft({ end: Number(e.target.value) })} className={`${inputCls} !py-1.5 !px-2 sm:!px-3.5 !w-[5.75rem] sm:!w-32`}>
            {ends.filter((h) => h > editing.draft.start).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
          </select>
        </div>
      </td>
      <td className="px-1 sm:px-5 py-2">
        <div className="relative w-20 min-[360px]:w-24 sm:w-32 ml-auto">
          <span className="hidden sm:block absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">RM</span>
          <input autoFocus type="number" min={0} step="0.5" value={editing.draft.rate} onChange={(e) => setDraft({ rate: e.target.value })}
            onKeyDown={(e) => { if (e.key === "Enter") save(group, rule); if (e.key === "Escape") setEditing(null); }}
            className={`${inputCls} !py-1.5 !px-2 sm:!pl-10 text-right`} />
        </div>
      </td>
      <td className="pr-4 sm:px-5 py-2 text-right whitespace-nowrap">
        <button disabled={busy} onClick={() => save(group, rule)} className="btn-3d btn-3d-dark p-2 lg:p-1.5 rounded-lg bg-brand-dark text-white hover:bg-black mr-1" aria-label={t("Save")}><Check size={16} /></button>
        <button onClick={() => setEditing(null)} className="p-2 lg:p-1.5 rounded-lg text-slate-500 hover:bg-slate-200" aria-label={t("Cancel")}><X size={16} /></button>
      </td>
    </tr>
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t("Pricing")} />

      <Notice tone="info">
        {t("Changes apply to new bookings immediately. Bookings already made keep the price they were paid at. Hours outside every band use the nearest band of that day.")}
      </Notice>
      {message && <Notice tone={message.ok ? "success" : "error"}>{message.text}</Notice>}

      <div className="flex gap-2 overflow-x-auto p-1 -m-1">
        {types.map((ct) => {
          const Icon = sportIcon(ct.sport);
          return (
            <button key={ct.type} onClick={() => { setActive(ct.type); setEditing(null); }}
              className={pill(current.type === ct.type)}>
              <Icon size={15} /> {t(ct.label)}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {current.groups.map((g) => (
          <Panel key={g.group} title={groupLabel(g.group)} bodyClassName="overflow-x-auto"
            action={<button onClick={() => {
              const last = g.rules[g.rules.length - 1];
              const start = last ? Math.min(last.end, CLOSING_HOUR - 1) : OPENING_HOUR;
              startEdit(`new:${g.group}`, { start, end: Math.min(start + 1, CLOSING_HOUR), rate: last ? String(last.rate) : "" });
            }} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-primary hover:underline"><Plus size={15} /> {t("Add band")}</button>}>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-slate-500 bg-slate-50">
                  <th className="px-4 sm:px-5 py-2.5 font-semibold">{t("Time")}</th>
                  <th className="px-4 sm:px-5 py-2.5 font-semibold text-right">{t("Per hour")}</th>
                  <th className="px-4 sm:px-5 py-2.5 w-24" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {g.rules.map((r) => editing?.key === String(r.id) ? <FragmentRow key={r.id}>{editorRow(g.group, r)}</FragmentRow> : (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-4 sm:px-5 py-3 text-slate-700">{hourLabel(r.start)} – {hourLabel(r.end)}</td>
                    <td className="px-4 sm:px-5 py-3 text-right font-display text-xl font-bold text-brand-dark num-3d">{money(r.rate)}</td>
                    <td className="px-4 sm:px-5 py-3 text-right whitespace-nowrap">
                      <button onClick={() => startEdit(String(r.id), { start: r.start, end: r.end, rate: String(r.rate) })} className="p-2 lg:p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label={t("Edit rate")}><Pencil size={15} /></button>
                      <button onClick={() => remove(g.group, r)} className="p-2 lg:p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={t("Remove rate")}><Trash2 size={15} /></button>
                    </td>
                  </tr>
                ))}
                {editing?.key === `new:${g.group}` && editorRow(g.group)}
                {g.rules.length === 0 && editing?.key !== `new:${g.group}` && (
                  <tr><td colSpan={3} className="px-5 py-4 text-sm text-amber-700">{t("No rate set — these days cannot be booked. Add a band.")}</td></tr>
                )}
              </tbody>
            </table>
          </Panel>
        ))}
      </div>
      {confirmDialog}
    </div>
  );
}

function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
