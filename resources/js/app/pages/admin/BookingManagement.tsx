import { useEffect, useState } from "react";
import { Search, CalendarCheck, Plus, Download, LogIn, XCircle, Eye } from "lucide-react";
import { apiFetch } from "../../api";
import { PageHeader, Panel, StatusBadge, EmptyState, Spinner, KindTag, Notice, money, sportIcon, titleCase, inputCls, btn } from "../../components/brand";
import { WalkInModal, CancelBookingModal, downloadCsv, send } from "../../components/admin";
import { BookingDetails, type AdminBooking } from "./Schedule";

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
    ["Booking", "Transaction", "Member", "Username", "Email", "Phone", "Court", "Sport", "Type", "Date", "Time", "Amount (RM)", "Payment", "Status", "Source", "Checked in", "Cancel reason", "Created"],
    rows.map((b) => [b.ref, b.txnID, titleCase(b.member), b.username, b.email, b.phone, b.facility, b.sport, b.isMatch ? "Social match" : "Court", b.date, b.time.replace("–", "-"), b.amount.toFixed(2), b.paymentStatus, b.bookingStatus, b.source, b.checkedInAt, b.cancelReason, b.createdAt]));

  useEffect(() => {
    const t = setTimeout(() => {
      setRows(null);
      apiFetch(`/admin/bookings?${new URLSearchParams({ when, status, q })}`).then((r) => r.json())
        .then((d) => { if (d.success) { setRows(d.bookings); setTotal(d.total); } })
        .catch(() => setRows([]));
    }, 250);
    return () => clearTimeout(t);
  }, [when, status, q, reload]);

  const revenue = (rows ?? []).filter((r) => r.paymentStatus === "Paid" && r.bookingStatus !== "Cancelled").reduce((s, r) => s + r.amount, 0);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Schedule" title="Bookings" subtitle={rows ? `${total} booking${total === 1 ? "" : "s"} · ${money(revenue)} paid${total > rows.length ? ` (showing first ${rows.length})` : ""}` : "Loading..."}
        actions={<>
          <button onClick={exportCsv} disabled={!rows?.length} className={btn.ghost}><Download size={16} /> Export CSV</button>
          <button onClick={() => setWalkIn(true)} className={btn.primary}><Plus size={18} /> Walk-in booking</button>
        </>} />

      {message && <Notice tone={message.ok ? "success" : "error"}>{message.text}</Notice>}

      <Panel bodyClassName="">
        <div className="p-4 border-b border-slate-100 flex flex-col lg:flex-row gap-3 lg:items-center">
          <div className="inline-flex p-1 rounded-xl bg-slate-100">
            {WHEN.map((w) => (
              <button key={w.key} onClick={() => setWhen(w.key)}
                className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition ${when === w.key ? "bg-white text-brand-dark shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>{w.label}</button>
            ))}
          </div>
          <div className="relative flex-1 max-w-md">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search member, court, BKG- or TXN- ref..." className={`${inputCls} pl-10`} />
          </div>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} lg:w-44`}>
            <option value="">All statuses</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Pending">Awaiting payment</option>
            <option value="Cancelled">Cancelled</option>
            <option value="Refunded">Refunded</option>
          </select>
        </div>

        {!rows ? <Spinner /> : rows.length === 0 ? <EmptyState icon={CalendarCheck} title="No bookings found">Try another date range or filter.</EmptyState> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[900px]">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-slate-500 bg-slate-50">
                  <th className="px-5 py-3 font-semibold">Booking</th>
                  <th className="px-5 py-3 font-semibold">Member</th>
                  <th className="px-5 py-3 font-semibold">Court</th>
                  <th className="px-5 py-3 font-semibold">Session</th>
                  <th className="px-5 py-3 font-semibold text-right">Amount</th>
                  <th className="px-5 py-3 font-semibold">Payment</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((b) => {
                  const Icon = sportIcon(b.sport);
                  return (
                    <tr key={b.id} className={`hover:bg-slate-50/70 border-l-4 ${b.isMatch ? "border-l-match" : "border-l-brand-primary"}`}>
                      <td className="px-5 py-3">
                        <p className="font-mono text-xs font-semibold text-slate-700">{b.ref}</p>
                        <p className="font-mono text-[11px] text-slate-400">{b.txnID}</p>
                      </td>
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-800 truncate max-w-[200px]">{titleCase(b.member)}</p>
                        <p className="text-xs text-slate-500">@{b.username}</p>
                      </td>
                      <td className="px-5 py-3">
                        <span className="flex items-center gap-2 text-slate-700"><Icon size={15} className={`${b.isMatch ? "text-match" : "text-brand-primary"} shrink-0`} /> {b.facility}</span>
                        <div className="mt-1"><KindTag kind={b.isMatch ? "match" : "court"} label={b.isMatch ? (b.matchTitle ? `Match · ${b.matchTitle}` : "Social Match") : "Court"} /></div>
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        <p className="font-medium text-slate-800">{b.date}</p>
                        <p className="text-xs text-slate-500">{b.time}</p>
                      </td>
                      <td className="px-5 py-3 text-right font-semibold">{money(b.amount)}</td>
                      <td className="px-5 py-3"><StatusBadge status={b.paymentStatus} /></td>
                      <td className="px-5 py-3">
                        <StatusBadge status={b.bookingStatus} />
                        {b.checkedInAt && <p className="text-[11px] text-slate-500 mt-1">✓ In at {b.checkedInAt}</p>}
                        {b.source === "Counter" && <p className="text-[11px] text-slate-500 mt-1">Walk-in</p>}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        {b.canCheckIn && <button onClick={() => checkIn(b)} className="inline-flex items-center gap-1 px-2.5 py-1 mr-1 rounded-lg text-xs font-bold bg-brand-dark text-white hover:bg-black"><LogIn size={13} /> Check in</button>}
                        <button onClick={() => setSelected(b)} title="Details" aria-label="Details" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"><Eye size={16} /></button>
                        {b.canCancel && <button onClick={() => setCancelling(b)} title="Cancel booking" aria-label="Cancel booking" className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><XCircle size={16} /></button>}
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
