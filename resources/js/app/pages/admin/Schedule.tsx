import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, CalendarDays, Plus, Banknote, Percent, UserCheck, Clock, Mail, Phone, LogIn, XCircle, Wrench, Printer } from "lucide-react";
import { apiFetch } from "../../api";
import { DateInput, PageHeader, Panel, Notice, Spinner, StatCard, StatusBadge, KindTag, money, sportIcon, titleCase, btn, inputCls, pill } from "../../components/brand";
import { Modal, WalkInModal, CancelBookingModal, send, type WalkInPreset } from "../../components/admin";
import { hourLabel, minBookingDate, isPastSlot } from "../../time";
import { receipt } from "../../receipts";
import { t } from "../../i18n";

type Court = { id: number; name: string; type: string; sport: string; status: string };
export type AdminBooking = {
  id: number; ref: string; txnID: string | null; member: string; username: string | null; isGuest: boolean; hasReceipt: boolean; email: string | null; phone: string | null;
  facility: string; sport: string; date: string; isoDate: string; time: string; amount: number; paymentStatus: string; bookingStatus: string;
  isMatch: boolean; matchTitle: string | null; matchHasOtherCourts?: boolean; source: string; checkedInAt: string | null; cancelReason: string | null;
  canCancel: boolean; canCheckIn: boolean; facilityID?: number; start?: number; end?: number;
};
type Day = {
  date: string; label: string; today: string; open: number; close: number; courts: Court[]; bookings: AdminBooking[];
  summary: { bookings: number; revenue: number; checkedIn: number; pending: number; occupancy: number };
};

const COL = 64; // px per hour
const shift = (date: string, days: number) => {
  const d = new Date(date + "T00:00");
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function Schedule() {
  const [date, setDate] = useState(minBookingDate());
  const [day, setDay] = useState<Day | null>(null);
  const [sport, setSport] = useState("All");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [selected, setSelected] = useState<AdminBooking | null>(null);
  const [walkIn, setWalkIn] = useState<WalkInPreset | null>(null);
  const [cancelling, setCancelling] = useState<AdminBooking | null>(null);
  const [, tick] = useState(0);

  const load = useCallback(() => {
    apiFetch(`/admin/schedule?date=${date}`).then((r) => r.json()).then((d) => d.success && setDay(d)).catch(() => setMessage({ ok: false, text: t("Could not load the schedule.") }));
  }, [date]);
  useEffect(() => { setDay(null); load(); }, [load]);
  useEffect(() => { const timer = setInterval(() => { tick((n) => n + 1); load(); }, 60_000); return () => clearInterval(timer); }, [load]); // live "now" line + refresh

  const done = (text: string) => { setWalkIn(null); setCancelling(null); setSelected(null); setMessage({ ok: true, text }); load(); };

  const checkIn = async (b: AdminBooking) => {
    const r = await send(`/admin/bookings/${b.id}/check-in`, "POST");
    setSelected(null);
    setMessage({ ok: r.ok, text: r.message });
    load();
  };

  const hours = day ? Array.from({ length: day.close - day.open }, (_, i) => day.open + i) : [];
  const courts = (day?.courts ?? []).filter((c) => sport === "All" || c.sport === sport);
  const sports = ["All", ...new Set((day?.courts ?? []).map((c) => c.sport))];

  // "now" line on today's grid (after midnight still counts as the same operating day)
  let nowAt: number | null = null;
  if (day && day.date === day.today) {
    const n = new Date();
    const h = n.getHours() + n.getMinutes() / 60 + (n.getHours() < day.close - 24 ? 24 : 0);
    if (h >= day.open && h <= day.close) nowAt = (h - day.open) * COL;
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("Schedule")} subtitle={day?.label ?? t("Loading...")}
        actions={<button onClick={() => setWalkIn({ date })} className={btn.primary}><Plus size={18} /> {t("Walk-in booking")}</button>} />

      {message && <Notice tone={message.ok ? "success" : "error"}>{message.text}</Notice>}

      {day && (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard label={t("Bookings")} value={day.summary.bookings} icon={CalendarDays} tone="dark" hint={day.summary.pending ? t("{n} awaiting payment", { n: day.summary.pending }) : t("All paid")} />
          <StatCard label={t("Revenue")} value={money(day.summary.revenue)} icon={Banknote} />
          <StatCard label={t("Occupancy")} value={`${day.summary.occupancy}%`} icon={Percent} />
          <StatCard label={t("Checked in")} value={`${day.summary.checkedIn}/${day.summary.bookings}`} icon={UserCheck} />
        </div>
      )}

      <Panel bodyClassName="">
        <div className="p-4 border-b border-slate-100 flex flex-col xl:flex-row gap-3 xl:items-center">
          <div className="flex items-center gap-2">
            <button onClick={() => setDate(shift(date, -1))} className="btn-3d btn-3d-light shrink-0 p-2 rounded-lg border border-slate-200 bg-white" aria-label={t("Previous day")}><ChevronLeft size={18} /></button>
            <DateInput value={date} onChange={(e) => e.target.value && setDate(e.target.value)} wrap="min-w-0 flex-1 sm:flex-none sm:w-44 max-sm:[&>svg]:left-2.5" className={`${inputCls} !pr-1 max-sm:!pl-8`} />
            <button onClick={() => setDate(shift(date, 1))} className="btn-3d btn-3d-light shrink-0 p-2 rounded-lg border border-slate-200 bg-white" aria-label={t("Next day")}><ChevronRight size={18} /></button>
            <button onClick={() => setDate(minBookingDate())} className="px-1 sm:px-3 py-2 rounded-lg text-sm font-semibold text-brand-primary hover:bg-brand-primary/5">{t("Today")}</button>
          </div>
          <div className="flex gap-2 overflow-x-auto p-1 -m-1 xl:ml-auto">
            {sports.map((s) => (
              <button key={s} onClick={() => setSport(s)} className={`${pill(sport === s)} !px-3 !py-2 lg:!py-1.5 !text-xs`}>{t(s)}</button>
            ))}
          </div>
        </div>

        <div className="px-4 py-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 border-b border-slate-100">
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-brand-primary" /> {t("Court booking")}</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-match" /> {t("Social match")}</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-amber-400" /> {t("Awaiting payment")}</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-brand-dark" /> {t("Checked in")}</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-slate-200" /> {t("Maintenance")}</span>
          <span className="sm:ml-auto">{t("Click an empty slot to book a walk-in.")}</span>
        </div>

        {!day ? <Spinner /> : (
          <div className="overflow-x-auto">
            <div style={{ width: `calc(var(--name) + ${hours.length * COL}px)` }} className="relative [--name:7rem] sm:[--name:11rem]">
              {/* hour header */}
              <div className="flex sticky top-0 z-20 bg-slate-50 border-b border-slate-200">
                <div className="w-[var(--name)] shrink-0 sticky left-0 z-30 bg-slate-50 px-3 sm:px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-500">{t("Court")}</div>
                {hours.map((h) => <div key={h} style={{ width: COL }} className="shrink-0 py-2 text-[11px] font-semibold text-slate-500 border-l border-slate-200 pl-1">{hourLabel(h).replace(" (+1)", "⁺")}</div>)}
              </div>

              {courts.map((c) => {
                const Icon = sportIcon(c.sport);
                const down = c.status === "Maintenance";
                const rows = day.bookings.filter((b) => b.facilityID === c.id);
                return (
                  <div key={c.id} className="flex border-b border-slate-100 h-14 relative group">
                    <div className="w-[var(--name)] shrink-0 sticky left-0 z-10 bg-white px-3 sm:px-4 flex items-center gap-2 border-r border-slate-200">
                      <Icon size={14} className="hidden sm:block text-slate-400 shrink-0" />
                      <span className="text-xs sm:text-sm font-medium text-slate-700 line-clamp-2" title={c.name}>{c.name}</span>
                      {down && <Wrench size={13} className="text-amber-500 shrink-0" />}
                    </div>
                    <div className="relative flex" style={{ width: hours.length * COL }}>
                      {hours.map((h) => {
                        const past = isPastSlot(day.date, h);
                        const can = !down && !past;
                        return (
                          <button key={h} type="button" disabled={!can} onClick={() => setWalkIn({ date: day.date, startHour: h, facilityID: c.id, sport: c.sport })}
                            style={{ width: COL }} title={can ? t("Book {court} at {time}", { court: c.name, time: hourLabel(h) }) : undefined}
                            className={`shrink-0 h-full border-l border-slate-100 ${down ? "bg-slate-100 [background-image:repeating-linear-gradient(45deg,transparent,transparent_6px,rgba(0,0,0,.04)_6px,rgba(0,0,0,.04)_12px)]" : past ? "bg-slate-50/60" : "hover:bg-brand-primary/5"}`} />
                        );
                      })}
                      {rows.map((b) => {
                        const color = b.paymentStatus !== "Paid" ? "bg-amber-400 text-amber-950" : b.checkedInAt ? "bg-brand-dark text-white" : b.isMatch ? "bg-match text-white" : "bg-brand-primary text-white";
                        return (
                          <button key={b.id} type="button" onClick={() => setSelected(b)}
                            style={{ left: ((b.start ?? 0) - day.open) * COL + 2, width: ((b.end ?? 0) - (b.start ?? 0)) * COL - 4 }}
                            className={`absolute top-1.5 bottom-1.5 rounded-lg px-2 text-left chip-3d overflow-hidden hover:-translate-y-0.5 hover:brightness-110 transition ${color}`}>
                            <span className="block text-xs font-bold truncate">{b.isMatch ? (b.matchTitle || t("Social match")) : titleCase(b.member)}</span>
                            <span className="block text-[10px] opacity-80 truncate">{b.checkedInAt ? `✓ ${t("In {time}", { time: b.checkedInAt })}` : b.paymentStatus !== "Paid" ? t("Awaiting payment") : b.time}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {nowAt !== null && <div className="absolute top-0 bottom-0 w-0.5 bg-brand-primary z-20 pointer-events-none" style={{ left: `calc(var(--name) + ${nowAt}px)` }}><span className="absolute -top-0 -left-1 w-2.5 h-2.5 rounded-full bg-brand-primary" /></div>}
              {courts.length === 0 && <p className="p-8 text-center text-slate-500">{t("No courts.")}</p>}
            </div>
          </div>
        )}
      </Panel>

      {selected && (
        <BookingDetails booking={selected} onClose={() => setSelected(null)}
          onCheckIn={() => checkIn(selected)} onCancel={() => { setCancelling(selected); setSelected(null); }} />
      )}
      {cancelling && <CancelBookingModal booking={cancelling} onClose={() => setCancelling(null)} onDone={done} />}
      {walkIn && <WalkInModal preset={walkIn} onClose={() => setWalkIn(null)} onDone={done} />}
    </div>
  );
}

export function BookingDetails({ booking: b, onClose, onCheckIn, onCancel }: { booking: AdminBooking; onClose: () => void; onCheckIn: () => void; onCancel: () => void }) {
  const Icon = sportIcon(b.sport);
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(false);
  const printReceipt = async () => {
    setError("");
    setPrinting(true);
    try { await receipt(b.txnID, "print", true); }
    catch (e) { setError((e as Error).message); }
    finally { setPrinting(false); }
  };
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-4 py-2 border-b border-slate-100 last:border-0 text-sm"><span className="text-slate-500">{label}</span><span className="text-right text-slate-800 font-medium">{value}</span></div>
  );
  return (
    <Modal title={b.ref} subtitle={<span className="flex items-center gap-1.5"><Icon size={14} /> {b.facility}</span>} onClose={onClose}
      footer={<>
        {b.hasReceipt && <button onClick={printReceipt} disabled={printing} className={btn.ghost}><Printer size={16} /> {t("Print receipt")}</button>}
        {b.canCancel && <button onClick={onCancel} className={`${btn.ghost} !text-red-600`}><XCircle size={16} /> {t("Cancel booking")}</button>}
        {b.canCheckIn && <button onClick={onCheckIn} className={btn.dark}><LogIn size={16} /> {t("Check in")}</button>}
        {!b.canCancel && !b.canCheckIn && <button onClick={onClose} className={btn.ghost}>{t("Close")}</button>}
      </>}>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <StatusBadge status={b.bookingStatus} />
        <StatusBadge status={b.paymentStatus} label={b.paymentStatus === "Pending" ? t("Awaiting payment") : undefined} />
        <KindTag kind={b.isMatch ? "match" : "court"} label={b.isMatch ? (b.matchTitle ? `${t("Match")} · ${b.matchTitle}` : t("Social Match")) : t("Court")} />
        {b.source === "Counter" && <StatusBadge status="Counter" label={t("Walk-in")} />}
      </div>
      <div className="p-4 rounded-2xl bg-slate-100 inset-3d">
        <p className="font-semibold text-slate-800">{titleCase(b.member)} <span className="text-slate-500 font-normal text-sm">{b.isGuest ? t("Guest") : `@${b.username}`}</span></p>
        {b.email && <p className="text-sm text-slate-600 flex items-center gap-1.5 mt-1"><Mail size={13} /> <a href={`mailto:${b.email}`} className="hover:underline">{b.email}</a></p>}
        {b.phone && <p className="text-sm text-slate-600 flex items-center gap-1.5"><Phone size={13} /> <a href={`tel:${b.phone}`} className="hover:underline">{b.phone}</a></p>}
      </div>
      <div>
        {row(t("Session"), <span className="flex items-center gap-1.5 justify-end"><Clock size={13} /> {b.date}, {b.time}</span>)}
        {row(t("Amount"), money(b.amount))}
        {row(t("Transaction"), <span className="font-mono text-xs">{b.txnID ?? "—"}</span>)}
        {row(t("Checked in"), b.checkedInAt ?? t("Not yet"))}
        {b.cancelReason && row(t("Cancel reason"), b.cancelReason)}
      </div>
      {!b.canCheckIn && b.bookingStatus === "Confirmed" && !b.checkedInAt && <p className="text-xs text-slate-500">{t("Check-in opens 1 hour before the session starts.")}</p>}
    </Modal>
  );
}
