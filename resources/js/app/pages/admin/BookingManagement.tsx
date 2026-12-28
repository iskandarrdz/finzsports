import { useEffect, useState } from "react";
import { Search, CalendarCheck, Plus, Download, LogIn, XCircle, Eye } from "lucide-react";
import { apiFetch } from "../../api";
import { PageHeader, Panel, StatusBadge, EmptyState, Spinner, KindTag, Notice, money, sportIcon, titleCase, inputCls, btn, seg } from "../../components/brand";
import { WalkInModal, CancelBookingModal, downloadCsv, send } from "../../components/admin";
import { BookingDetails, type AdminBooking } from "./Schedule";
import { t, tn } from "../../i18n";

type Row = AdminBooking & { createdAt: string };

const WHEN = [
  { key: "today", label: "Today" },
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
  { key: "all", label: "All" },
];

export default function BookingManagement() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [total, setTotal] = useState(0);
  const [when, setWhen] = useState("upcoming");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [selected, setSelected] = useState<Row | null>(null);
  const [cancelling, setCancelling] = useState<Row | null>(null);
  const [walkIn, setWalkIn] = useState(false);

  const done = (text: string) => { setWalkIn(false); setCancelling(null); setSelected(null); setMessage({ ok: true, text }); setReload((n) => n + 1); };
  const checkIn = async (b: Row) => {
    const r = await send(`/admin/bookings/${b.id}/check-in`, "POST");
    setSelected(null);
    setMessage({ ok: r.ok, text: r.message });
    setReload((n) => n + 1);
  };
  const exportCsv = () => rows && downloadCsv(`finz-bookings-${when}-${new Date().toISOString().slice(0, 10)}.csv`,
    ["Booking", "Transaction", "Member", "Username", "Email", "Phone", "Court", "Sport", "Type", "Date", "Time", "Amount (RM)", "Payment", "Status", "Source", "Checked in", "Cancel reason", "Created"].map((h) => t(h)),
    rows.map((b) => [b.ref, b.txnID, titleCase(b.member), b.isGuest ? t("Guest") : b.username, b.email, b.phone, b.facility, b.sport, b.isMatch ? "Social match" : "Court", b.date, b.time.replace("–", "-"), b.amount.toFixed(2), b.paymentStatus, b.bookingStatus, b.source, b.checkedInAt, b.cancelReason, b.createdAt]));

  useEffect(() => {
    const timer = setTimeout(() => {
      setRows(null);
      apiFetch(`/admin/bookings?${new URLSearchParams({ when, status, q })}`).then((r) => r.json())
        .then((d) => { if (d.success) { setRows(d.bookings); setTotal(d.total); } })
        .catch(() => setRows([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [when, status, q, reload]);

  const revenue = (rows ?? []).filter((r) => r.paymentStatus === "Paid" && r.bookingStatus !== "Cancelled").reduce((s, r) => s + r.amount, 0);

  return (
    <div className="space-y-6">
      <PageHeader title={t("Bookings")} subtitle={rows ? `${tn(total, "{n} booking", "{n} bookings")} · ${t("{amount} paid", { amount: money(revenue) })}${total > rows.length ? ` ${t("(showing first {n})", { n: rows.length })}` : ""}` : t("Loading...")}
        actions={<>
          <button onClick={exportCsv} disabled={!rows?.length} className={btn.ghost}><Download size={16} /> {t("Export CSV")}</button>
          <button onClick={() => setWalkIn(true)} className={btn.primary}><Plus size={18} /> {t("Walk-in booking")}</button>
        </>} />

      {message && <Notice tone={message.ok ? "success" : "error"}>{message.text}</Notice>}

      <Panel bodyClassName="">
        <div className="p-4 border-b border-slate-100 flex flex-col xl:flex-row gap-3 xl:items-center">
          <div className={seg.track}>
            {WHEN.map((w) => (
              <button key={w.key} onClick={() => setWhen(w.key)}
                className={seg.item(when === w.key)}>{t(w.label)}</button>
            ))}
          </div>
          <div className="relative flex-1 max-w-md">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search member, court, BKG- or TXN- ref...")} className={`${inputCls} pl-10`} />
          </div>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} xl:w-44`}>
            <option value="">{t("All statuses")}</option>
            <option value="Confirmed">{t("Confirmed")}</option>
            <option value="Pending">{t("Awaiting payment")}</option>
            <option value="Cancelled">{t("Cancelled")}</option>
            <option value="Refunded">{t("Refunded")}</option>
          </select>
        </div>

        {!rows ? <Spinner /> : rows.length === 0 ? <EmptyState icon={CalendarCheck} title={t("No bookings found")}>{t("Try another date range or filter.")}</EmptyState> : (
          <div className="overflow-x-auto">
            <table className="table-cards w-full text-sm md:min-w-[900px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-slate-500 bg-slate-50">
                  <th className="px-5 py-3 font-semibold">{t("Booking")}</th>
                  <th className="px-5 py-3 font-semibold">{t("Member")}</th>
                  <th className="px-5 py-3 font-semibold">{t("Court")}</th>
                  <th className="px-5 py-3 font-semibold">{t("Session")}</th>
                  <th className="px-5 py-3 font-semibold text-right">{t("Amount")}</th>
                  <th className="px-5 py-3 font-semibold">{t("Payment")}</th>
                  <th className="px-5 py-3 font-semibold">{t("Status")}</th>
                  <th className="px-5 py-3 font-semibold text-right">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((b) => {
                  const Icon = sportIcon(b.sport);
                  return (
                    <tr key={b.id} className={`hover:bg-slate-50/70 border-l-4 ${b.isMatch ? "border-l-match" : "border-l-brand-primary"}`}>
                      <td data-label={t("Booking")} className="px-5 py-3">
                        <p className="font-mono text-xs font-semibold text-slate-700">{b.ref}</p>
                        <p className="font-mono text-[11px] text-slate-400">{b.txnID}</p>
                      </td>
                      <td data-label={t("Member")} className="px-5 py-3">
                        <p className="font-medium text-slate-800 md:truncate md:max-w-[200px]">{titleCase(b.member)}</p>
                        <p className="text-xs text-slate-500">{b.isGuest ? t("Guest") : `@${b.username}`}</p>
                      </td>
                      <td data-label={t("Court")} className="wide px-5 py-3">
                        <span className="flex items-center gap-2 text-slate-700"><Icon size={15} className={`${b.isMatch ? "text-match" : "text-brand-primary"} shrink-0`} /> {b.facility}</span>
                        <div className="mt-1"><KindTag className="max-w-full !whitespace-normal md:!whitespace-nowrap" kind={b.isMatch ? "match" : "court"} label={b.isMatch ? (b.matchTitle ? `${t("Match")} · ${b.matchTitle}` : t("Social Match")) : t("Court")} /></div>
                      </td>
                      <td data-label={t("Session")} className="px-5 py-3 whitespace-nowrap">
                        <p className="font-medium text-slate-800">{b.date}</p>
                        <p className="text-xs text-slate-500">{b.time}</p>
                      </td>
                      <td data-label={t("Amount")} className="px-5 py-3 text-right font-semibold">{money(b.amount)}</td>
                      <td data-label={t("Payment")} className="px-5 py-3"><StatusBadge status={b.paymentStatus} /></td>
                      <td data-label={t("Status")} className="px-5 py-3">
                        <StatusBadge status={b.bookingStatus} />
                        {b.checkedInAt && <p className="text-[11px] text-slate-500 mt-1">✓ {t("In at {time}", { time: b.checkedInAt })}</p>}
                        {b.source === "Counter" && <p className="text-[11px] text-slate-500 mt-1">{t("Walk-in")}</p>}
                      </td>
                      <td className="wide px-5 py-3 text-right whitespace-nowrap">
                        {b.canCheckIn && <button onClick={() => checkIn(b)} className="btn-3d btn-3d-dark inline-flex items-center gap-1 px-2.5 py-2 lg:py-1 mr-1 rounded-lg text-xs font-bold bg-brand-dark text-white hover:bg-black"><LogIn size={13} /> {t("Check in")}</button>}
                        <button onClick={() => setSelected(b)} title={t("Details")} aria-label={t("Details")} className="inline-flex items-center gap-1 p-2 lg:p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"><Eye size={16} /> <span className="md:hidden text-xs font-semibold">{t("Details")}</span></button>
                        {b.canCancel && <button onClick={() => setCancelling(b)} title={t("Cancel booking")} aria-label={t("Cancel booking")} className="inline-flex items-center gap-1 p-2 lg:p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><XCircle size={16} /> <span className="md:hidden text-xs font-semibold">{t("Cancel booking")}</span></button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {selected && <BookingDetails booking={selected} onClose={() => setSelected(null)} onCheckIn={() => checkIn(selected)} onCancel={() => { setCancelling(selected); setSelected(null); }} />}
      {cancelling && <CancelBookingModal booking={cancelling} onClose={() => setCancelling(null)} onDone={done} />}
      {walkIn && <WalkInModal onClose={() => setWalkIn(false)} onDone={done} />}
    </div>
  );
}
