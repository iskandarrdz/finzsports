import { useEffect, useState, type ReactNode } from "react";
import { X, Search, UserRound, Check, Banknote } from "lucide-react";
import { apiFetch } from "../api";
import { useConfirm } from "./ConfirmDialog";
import { DateInput, Notice, Spinner, money, btn, seg, inputCls, titleCase, sportIcon } from "./brand";
import { t, tn, tr, locale } from "../i18n";
import { startHourOptions, durationOptions, firstAvailableHour, minBookingDate, hourLabel } from "../time";

/* ---------- shared building blocks for the staff portal ---------- */

export function Modal({ title, subtitle, onClose, children, footer, wide = false }: {
  title: string; subtitle?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 !m-0 z-[90] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`bg-white modal-3d w-full ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"} max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl overflow-hidden`}>
        <div className="h-1.5 bg-gradient-to-r from-brand-primary via-brand-primary to-brand-dark shrink-0" />
        <header className="flex items-start justify-between gap-4 px-6 pt-5 pb-3 shrink-0">
          <div>
            <h3 className="font-display text-2xl font-bold uppercase italic leading-tight text-brand-dark">{title}</h3>
            {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="p-2 -mr-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label={t("Close")}><X size={20} /></button>
        </header>
        <div className="px-6 pb-5 overflow-y-auto space-y-4">{children}</div>
        {footer && <footer className="px-6 py-4 border-t border-slate-100 bg-slate-50 inset-3d flex flex-wrap justify-end gap-2 shrink-0">{footer}</footer>}
      </div>
    </div>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">{label}</span>
      {children}
      {error ? <span className="block text-xs text-red-600 mt-1">{error}</span> : hint && <span className="block text-xs text-slate-500 mt-1">{hint}</span>}
    </label>
  );
}

/** POST/PUT/DELETE helper: returns {ok, message, errors, data}. */
export async function send(path: string, method: string, body?: unknown) {
  try {
    const res = await apiFetch(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    const errors: Record<string, string> = {};
    Object.entries(data.errors ?? {}).forEach(([k, v]) => { errors[k] = Array.isArray(v) ? String(v[0]) : String(v); });
    return { ok: res.ok && data.success !== false, message: (data.message as string) || t(res.ok ? "Done." : "Something went wrong."), errors, data };
  } catch {
    return { ok: false, message: t("Could not reach the server."), errors: {} as Record<string, string>, data: {} };
  }
}

/** Download rows as a CSV file (opens in Excel). */
export function downloadCsv(filename: string, header: string[], rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    let s = v === null || v === undefined ? "" : String(v);
    if (/^[=@\t\r]|^[+-](?![\d\s().-]*$)/.test(s)) s = `'${s}`; // a name like "=1+1" must not run as an Excel formula
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = "﻿" + [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ---------- walk-in booking at the counter ---------- */

type Member = { id: number; ref: string; name: string; username: string; email: string; phone: string | null; role: string };
type Court = { facilityID: number; facilityName: string; status: string; rate: number | null; subtotal: number | null };
const SPORTS = ["Badminton", "Futsal", "Pickleball"];
const METHODS = ["Cash", "Card terminal", "DuitNow QR (counter)"];

export type WalkInPreset = { sport?: string; date?: string; startHour?: number; facilityID?: number };

export function WalkInModal({ preset, onClose, onDone }: { preset?: WalkInPreset; onClose: () => void; onDone: (message: string) => void }) {
  const [confirm, confirmDialog] = useConfirm();
  const [q, setQ] = useState("");
  const [members, setMembers] = useState<Member[] | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [isGuest, setIsGuest] = useState(false); // no account: just a name, and optional contact details
  const [guest, setGuest] = useState({ name: "", phone: "", email: "" });
  const [sport, setSport] = useState(preset?.sport && SPORTS.includes(preset.sport) ? preset.sport : "Badminton");
  const [date, setDate] = useState(preset?.date && preset.date >= minBookingDate() ? preset.date : minBookingDate());
  const [startHour, setStartHour] = useState<number>(preset?.startHour ?? firstAvailableHour(minBookingDate()) ?? 8);
  const [duration, setDuration] = useState(1);
  const [courts, setCourts] = useState<Court[] | null>(null);
  const [picked, setPicked] = useState<number[]>(preset?.facilityID ? [preset.facilityID] : []);
  const [method, setMethod] = useState(METHODS[0]);
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // member search
  useEffect(() => {
    if (member || isGuest) return;
    const timer = setTimeout(() => {
      apiFetch(`/admin/users?${new URLSearchParams({ q, role: "User" })}`).then((r) => r.json())
        .then((d) => setMembers(d.success ? d.users.slice(0, 8) : [])).catch(() => setMembers([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [q, member, isGuest]);

  // keep the slot valid when the date changes
  useEffect(() => {
    const opts = startHourOptions(date);
    if (opts.find((o) => o.value === startHour)?.disabled) setStartHour(firstAvailableHour(date) ?? 8);
  }, [date]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (durationOptions(startHour).find((o) => o.value === duration)?.disabled) setDuration(1);
  }, [startHour]); // eslint-disable-line react-hooks/exhaustive-deps

  // live availability for the chosen slot
  useEffect(() => {
    setCourts(null);
    setError("");
    apiFetch(`/availability?${new URLSearchParams({ sport, date, startHour: String(startHour), duration: String(duration) })}`).then((r) => r.json())
      .then((d) => {
        if (!d.success) { setCourts([]); setError(d.message || t("That slot can't be booked.")); return; }
        setCourts(d.facilities);
        setPicked((p) => p.filter((id) => d.facilities.some((c: Court) => c.facilityID === id && c.status === "Available")));
      })
      .catch(() => setCourts([]));
  }, [sport, date, startHour, duration]);

  const chosen = (courts ?? []).filter((c) => picked.includes(c.facilityID));
  const total = chosen.reduce((s, c) => s + (c.subtotal ?? 0), 0);
  const slot = `${new Date(date + "T00:00").toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" })}, ${hourLabel(startHour)} – ${hourLabel(startHour + duration)}`;

  const guestEmail = guest.email.trim();
  const customer = isGuest ? guest.name.trim() : member?.name ?? "";
  const hasCustomer = isGuest ? customer.length >= 2 : member !== null;

  const submit = async () => {
    if (!hasCustomer || chosen.length === 0) return;
    const ok = await confirm([
      { title: t("Check the booking"), message: <><p><strong>{titleCase(customer)}</strong>{isGuest && ` (${t("Guest")})`} · {chosen.map((c) => c.facilityName).join(", ")}</p><p>{slot}</p></>, confirmText: t("Continue") },
      { title: t("Collect {amount}?", { amount: money(total) }), message: <p>{tr(!isGuest ? "Confirm the member has paid {amount} by {method}. The booking is confirmed straight away and a receipt is emailed to them."
        : guestEmail ? "Confirm the guest has paid {amount} by {method}. The booking is confirmed straight away and a receipt is emailed to them."
        : "Confirm the guest has paid {amount} by {method}. The booking is confirmed straight away. You can print the receipt from the booking.", { amount: <strong>{money(total)}</strong>, method: <strong>{t(method)}</strong> })}</p>, confirmText: t("Payment received"), tone: "payment" },
    ]);
    if (!ok) return;
    setBusy(true);
    const r = await send("/admin/bookings", "POST", { ...(isGuest ? { guest: { name: customer, phone: guest.phone.trim() || null, email: guestEmail || null } } : { userID: member?.id }), facilityIDs: picked, date, startHour, duration, method, reference: reference || null });
    setBusy(false);
    if (r.ok) onDone(r.message);
    else setError(r.message);
  };

  return (
    <Modal title={t("Walk-in booking")} onClose={onClose} wide
      footer={<>
        <button onClick={onClose} className={btn.ghost}>{t("Cancel")}</button>
        <button onClick={submit} disabled={busy || !hasCustomer || chosen.length === 0} className={btn.primary}><Banknote size={18} /> {busy ? t("Booking...") : t("Book & collect {amount}", { amount: money(total) })}</button>
      </>}>
      {error && <Notice tone="error">{error}</Notice>}

      <div className={seg.track} role="group" aria-label={t("Who is playing?")}>
        <button type="button" aria-pressed={!isGuest} onClick={() => setIsGuest(false)} className={seg.item(!isGuest)}>{t("Member")}</button>
        <button type="button" aria-pressed={isGuest} onClick={() => setIsGuest(true)} className={seg.item(isGuest)}>{t("Guest (no account)")}</button>
      </div>

      {isGuest ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label={t("Guest name")}><input autoFocus value={guest.name} onChange={(e) => setGuest({ ...guest, name: e.target.value })} maxLength={100} className={inputCls} /></Field>
          <Field label={t("Phone (optional)")}><input type="tel" value={guest.phone} onChange={(e) => setGuest({ ...guest, phone: e.target.value })} maxLength={20} className={inputCls} /></Field>
          <Field label={t("Email (optional)")} hint={t("For the receipt and reminders.")}><input type="email" value={guest.email} onChange={(e) => setGuest({ ...guest, email: e.target.value })} maxLength={100} className={inputCls} /></Field>
        </div>
      ) : <Field label={t("Member")}>
        {member ? (
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-100 inset-3d">
            <div className="min-w-0">
              <p className="font-semibold text-slate-800 truncate">{titleCase(member.name)} <span className="text-xs font-normal text-slate-500">@{member.username}</span></p>
              <p className="text-xs text-slate-500 truncate">{member.email}{member.phone ? ` · ${member.phone}` : ""}</p>
            </div>
            <button type="button" onClick={() => setMember(null)} className="text-xs font-bold text-brand-primary hover:underline shrink-0">{t("Change")}</button>
          </div>
        ) : (
          <div>
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search name, username, email or phone...")} className={`${inputCls} pl-10`} />
            </div>
            <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
              {members === null ? <p className="p-3 text-sm text-slate-500">{t("Searching...")}</p>
                : members.length === 0 ? <p className="p-3 text-sm text-slate-500">{t("No member found. Choose Guest to book without an account.")}</p>
                : members.map((m) => (
                  <button type="button" key={m.id} onClick={() => setMember(m)} className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-3">
                    <UserRound size={16} className="text-slate-400 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-800 truncate">{titleCase(m.name)} <span className="font-normal text-slate-500">@{m.username}</span></span>
                      <span className="block text-xs text-slate-500 truncate">{m.email}{m.phone ? ` · ${m.phone}` : ""}</span>
                    </span>
                  </button>
                ))}
            </div>
          </div>
        )}
      </Field>}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Field label={t("Sport")}>
          <select value={sport} onChange={(e) => { setSport(e.target.value); setPicked([]); }} className={inputCls}>
            {SPORTS.map((s) => <option key={s} value={s}>{t(s)}</option>)}
          </select>
        </Field>
        <Field label={t("Date")}><DateInput value={date} min={minBookingDate()} onChange={(e) => e.target.value && setDate(e.target.value)} /></Field>
        <Field label={t("Start")}>
          <select value={startHour} onChange={(e) => setStartHour(Number(e.target.value))} className={inputCls}>
            {startHourOptions(date).map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
          </select>
        </Field>
        <Field label={t("Duration")}>
          <select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className={inputCls}>
            {durationOptions(startHour).map((o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
          </select>
        </Field>
      </div>

      <Field label={t("Courts")}>
        {courts === null ? <Spinner label={t("Checking availability...")} /> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {courts.map((c) => {
              const free = c.status === "Available";
              const on = picked.includes(c.facilityID);
              const Icon = sportIcon(sport);
              return (
                <button type="button" key={c.facilityID} disabled={!free}
                  onClick={() => setPicked((p) => on ? p.filter((x) => x !== c.facilityID) : [...p, c.facilityID])}
                  className={`flex items-center gap-3 p-3 rounded-xl border text-left transition ${on ? "border-brand-primary bg-brand-primary/5 ring-1 ring-brand-primary" : free ? "raised-3d bg-white border-slate-200 hover:border-slate-400" : "border-slate-100 opacity-50 cursor-not-allowed"}`}>
                  <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${on ? "chip-3d bg-brand-primary text-white" : "bg-slate-100 text-slate-500"}`}>{on ? <Check size={16} /> : <Icon size={16} />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-800 truncate">{c.facilityName}</span>
                    <span className="block text-xs text-slate-500">{free ? `${money(c.subtotal ?? 0)}` : t(c.status)}</span>
                  </span>
                </button>
              );
            })}
            {courts.length === 0 && !error && <p className="text-sm text-slate-500">{t("No courts for this sport.")}</p>}
          </div>
        )}
      </Field>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label={t("Payment method")}>
          <select value={method} onChange={(e) => setMethod(e.target.value)} className={inputCls}>
            {METHODS.map((m) => <option key={m} value={m}>{t(m)}</option>)}
          </select>
        </Field>
        <Field label={t("Reference (optional)")} hint={t("Terminal slip or QR transaction no.")}>
          <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} className={inputCls} placeholder={method === "Cash" ? "—" : t("e.g. 004512")} />
        </Field>
      </div>

      {chosen.length > 0 && (
        <div className="flex items-center justify-between p-4 rounded-2xl bg-carbon hero-3d text-white">
          <div><p className="text-xs uppercase tracking-wider text-white/60">{tn(chosen.length, "{n} court", "{n} courts")} · {slot}</p><p className="text-sm text-white/80">{isGuest ? t("Guests don't collect reward points") : t("+{n} reward points for the member", { n: Math.floor(total) })}</p></div>
          <p className="font-display text-3xl font-bold">{money(total)}</p>
        </div>
      )}
      {confirmDialog}
    </Modal>
  );
}

/* ---------- cancel a confirmed booking ---------- */

export type ActionBooking = { id: number; ref: string; member: string; facility: string; date: string; time: string; amount: number; paymentStatus: string; isMatch?: boolean; matchHasOtherCourts?: boolean; isGuest?: boolean };

export function CancelBookingModal({ booking, onClose, onDone }: { booking: ActionBooking; onClose: () => void; onDone: (message: string) => void }) {
  const [confirm, confirmDialog] = useConfirm();
  const paid = booking.paymentStatus === "Paid";
  const [reason, setReason] = useState("");
  const [refund, setRefund] = useState(paid);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const REASONS = ["Court maintenance", "Member requested cancellation", "Weather / outdoor court closed", "Double booking"].map((r) => t(r));

  const submit = async () => {
    if (reason.trim().length < 3) { setError(t(booking.isGuest ? "Give a short reason." : "Give a short reason. The member will see it.")); return; }
    const ok = await confirm([
      { title: t("Cancel {ref}?", { ref: booking.ref }), message: <p>{titleCase(booking.member)} · {booking.facility}<br />{booking.date}, {booking.time}{booking.isMatch && <><br /><strong>{t(booking.matchHasOtherCourts ? "The social match stays open on its other courts." : "The social match on this court is cancelled too.")}</strong></>}</p>, confirmText: t("Continue") },
      { title: t("This cannot be undone"), message: <p>{refund ? tr(booking.isGuest ? "Mark {amount} as refunded. Remember to return the money to the guest." : "Mark {amount} as refunded and take back the reward points. Remember to return the money to the member.", { amount: <strong>{money(booking.amount)}</strong> }) : t("The booking is cancelled without a refund.")}</p>, confirmText: t("Cancel Booking"), tone: "danger" },
    ]);
    if (!ok) return;
    setBusy(true);
    const r = await send(`/admin/bookings/${booking.id}/cancel`, "POST", { reason: reason.trim(), refund: paid && refund });
    setBusy(false);
    if (r.ok) onDone(r.message);
    else setError(r.message);
  };

  return (
    <Modal title={t("Cancel booking")} subtitle={`${booking.ref} · ${booking.facility} · ${booking.date}, ${booking.time}`} onClose={onClose}
      footer={<>
        <button onClick={onClose} className={btn.ghost}>{t("Keep booking")}</button>
        <button onClick={submit} disabled={busy} className={btn.danger}>{busy ? t("Cancelling...") : t("Cancel booking")}</button>
      </>}>
      {error && <Notice tone="error">{error}</Notice>}
      <Field label={t("Reason")} hint={booking.isGuest ? undefined : t("Shown to the member in My Bookings.")}>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={200} className={inputCls} placeholder={t("Why is this booking cancelled?")} />
      </Field>
      <div className="flex flex-wrap gap-2">
        {REASONS.map((r) => <button type="button" key={r} onClick={() => setReason(r)} className="px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 hover:bg-slate-200">{r}</button>)}
      </div>
      {paid && (
        <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer">
          <input type="checkbox" checked={refund} onChange={(e) => setRefund(e.target.checked)} className="mt-1 accent-brand-primary" />
          <span className="text-sm text-slate-700"><strong>{t("Refund {amount}", { amount: money(booking.amount) })}</strong><br /><span className="text-slate-500">{booking.isGuest ? t("Marks the payment as Refunded. Return the money via the original method.") : t("Marks the payment as Refunded and removes the {n} reward points it earned. Return the money via the original method.", { n: Math.floor(booking.amount) })}</span></span>
        </label>
      )}
      {confirmDialog}
    </Modal>
  );
}
