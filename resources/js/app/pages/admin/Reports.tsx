import { useEffect, useState, type ReactNode } from "react";
import { Wallet, CalendarCheck, Undo2, XCircle, Download, Printer, Trophy, MapPin, CreditCard, Store, ChevronLeft, ChevronRight, FileText } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { apiFetch } from "../../api";
import { t, tn } from "../../i18n";
import { pdfFile } from "../../receipts";
import { minBookingDate } from "../../time";
import { downloadCsv } from "../../components/admin";
import { PageHeader, Panel, StatCard, StatusBadge, KindTag, EmptyState, Spinner, Notice, Meter, BarGradient, DateInput, money, titleCase, btn, inputCls, pill, seg } from "../../components/brand";
import type { AdminBooking } from "./Schedule";

type Group = { name: string; bookings: number; revenue: number };
type Summary = {
  label: string;
  totals: { revenue: number; bookings: number; refunded: number; refundedCount: number; cancelled: number; kept: number; matches: number; vouchersExchanged: number; vouchersCollected: number };
  chart: { by: "day" | "month"; bars: { label: string; revenue: number; bookings: number }[] };
  bySport: Group[]; byCourt: Group[]; byMethod: Group[]; bySource: Group[];
};
type BookingRow = AdminBooking & { method: string | null };
type MatchRow = { id: number; title: string; sport: string; facility: string; host: string | null; level: string; date: string; time: string; endTime: string; joined: number; total: number; courtTotal: string; status: string };
type VoucherRow = { id: number; code: string; rewardName: string; pointsSpent: number; status: string; claimedOn: string | null; collectedOn: string | null; memberName: string | null; memberUsername: string | null };
type Tab = "bookings" | "matches" | "vouchers";
type Range = { from: string; to: string };

/* ---------- date ranges ---------- */

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => { const x = new Date(y, m, d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };

function presets(): { label: string; range: Range }[] {
  const today = minBookingDate(); // until 02:00 it is still yesterday's session
  const [y, m] = today.split("-").map(Number); // m is 1-12, so m - 1 is this month
  return [
    { label: "Today", range: { from: today, to: today } },
    { label: "This month", range: { from: iso(y, m - 1, 1), to: iso(y, m, 0) } },
    { label: "Last month", range: { from: iso(y, m - 2, 1), to: iso(y, m - 1, 0) } },
    { label: "This year", range: { from: iso(y, 0, 1), to: iso(y, 11, 31) } },
    { label: "Last year", range: { from: iso(y - 1, 0, 1), to: iso(y - 1, 11, 31) } },
  ];
}

const tooltipStyle = { borderRadius: 12, border: "1px solid var(--chart-tooltip-border)", background: "var(--chart-tooltip-bg)", color: "var(--chart-tooltip-text)", boxShadow: "0 8px 24px -12px rgba(0,0,0,.2)" };

function Breakdown({ title, icon, rows }: { title: string; icon: typeof Wallet; rows: Group[] }) {
  const max = Math.max(1, ...rows.map((r) => r.revenue));
  return (
    <Panel title={title} icon={icon}>
      {rows.length === 0 ? <p className="text-sm text-slate-500 text-center py-4">{t("No paid bookings in these dates.")}</p> : (
        <ul className="space-y-4">
          {rows.map((r) => (
            <li key={r.name}>
              <div className="flex justify-between gap-3 text-sm mb-1.5">
                <span className="font-semibold text-slate-700 min-w-0 break-words">{r.name}</span>
                <span className="text-slate-600 font-medium text-right shrink-0">{money(r.revenue)} <span className="text-slate-500 font-normal">· {tn(r.bookings, "{n} booking", "{n} bookings")}</span></span>
              </div>
              <Meter pct={(r.revenue / max) * 100} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* ---------- records ---------- */

const Th = ({ children, right }: { children: ReactNode; right?: boolean }) => <th className={`px-5 py-3 font-semibold ${right ? "text-right" : ""}`}>{children}</th>;
const HEAD = "text-left text-xs uppercase tracking-wider text-slate-500 bg-slate-50";

function BookingTable({ rows }: { rows: BookingRow[] }) {
  return (
    <table className="table-cards w-full text-sm md:min-w-[860px]">
      <thead><tr className={HEAD}><Th>{t("Booking")}</Th><Th>{t("Member")}</Th><Th>{t("Court")}</Th><Th>{t("Session")}</Th><Th right>{t("Amount")}</Th><Th>{t("Payment")}</Th><Th>{t("Status")}</Th></tr></thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((b) => (
          <tr key={b.id}>
            <td data-label={t("Booking")} className="px-5 py-3"><p className="font-mono text-xs font-semibold text-slate-700">{b.ref}</p><p className="font-mono text-[11px] text-slate-500">{b.txnID}</p></td>
            <td data-label={t("Member")} className="px-5 py-3"><p className="font-medium text-slate-800">{titleCase(b.member)}</p><p className="text-xs text-slate-500">{b.isGuest ? t("Guest") : b.username && `@${b.username}`}</p></td>
            <td data-label={t("Court")} className="px-5 py-3 text-slate-700"><p>{b.facility}</p>{b.isMatch && <KindTag kind="match" label={t("Match")} className="mt-1" />}</td>
            <td data-label={t("Session")} className="px-5 py-3"><p className="font-medium text-slate-800">{b.date}</p><p className="text-xs text-slate-500">{b.time}</p></td>
            <td data-label={t("Amount")} className="px-5 py-3 md:text-right font-semibold">{money(b.amount)}</td>
            <td data-label={t("Payment")} className="px-5 py-3"><StatusBadge status={b.paymentStatus} /><p className="text-xs text-slate-500 mt-1">{b.method}</p></td>
            <td data-label={t("Status")} className="px-5 py-3"><StatusBadge status={b.bookingStatus} />{b.cancelReason && <p className="text-xs text-slate-500 mt-1 max-w-[200px] break-words">{b.cancelReason}</p>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function MatchTable({ rows }: { rows: MatchRow[] }) {
  return (
    <table className="table-cards w-full text-sm md:min-w-[860px]">
      <thead><tr className={HEAD}><Th>{t("Match")}</Th><Th>{t("Host")}</Th><Th>{t("Court")}</Th><Th>{t("Session")}</Th><Th>{t("Players")}</Th><Th right>{t("Court fee")}</Th><Th>{t("Status")}</Th></tr></thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((m) => (
          <tr key={m.id}>
            <td data-label={t("Match")} className="wide px-5 py-3"><p className="font-medium text-slate-800 break-words">{m.title}</p><p className="text-xs text-slate-500">{t(m.sport)} · {t(m.level)}</p></td>
            <td data-label={t("Host")} className="px-5 py-3 text-slate-700">{titleCase(m.host)}</td>
            <td data-label={t("Court")} className="px-5 py-3 text-slate-700">{m.facility}</td>
            <td data-label={t("Session")} className="px-5 py-3"><p className="font-medium text-slate-800">{m.date}</p><p className="text-xs text-slate-500">{m.time} – {m.endTime}</p></td>
            <td data-label={t("Players")} className="px-5 py-3">{m.joined}/{m.total}</td>
            <td data-label={t("Court fee")} className="px-5 py-3 md:text-right font-semibold">{money(m.courtTotal)}</td>
            <td data-label={t("Status")} className="px-5 py-3"><StatusBadge status={m.status} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function VoucherTable({ rows }: { rows: VoucherRow[] }) {
  return (
    <table className="table-cards w-full text-sm md:min-w-[860px]">
      <thead><tr className={HEAD}><Th>{t("Voucher")}</Th><Th>{t("Member")}</Th><Th right>{t("Points")}</Th><Th>{t("Exchanged on")}</Th><Th>{t("Collected on")}</Th><Th>{t("Status")}</Th></tr></thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((v) => (
          <tr key={v.id}>
            <td data-label={t("Voucher")} className="wide px-5 py-3"><p className="font-medium text-slate-800">{v.rewardName}</p><p className="font-mono text-xs text-slate-500">{v.code}</p></td>
            <td data-label={t("Member")} className="px-5 py-3"><p className="font-medium text-slate-800">{titleCase(v.memberName)}</p>{v.memberUsername && <p className="text-xs text-slate-500">@{v.memberUsername}</p>}</td>
            <td data-label={t("Points")} className="px-5 py-3 md:text-right font-semibold">{v.pointsSpent}</td>
            <td data-label={t("Exchanged on")} className="px-5 py-3 text-slate-600">{v.claimedOn}</td>
            <td data-label={t("Collected on")} className="px-5 py-3 text-slate-600">{v.collectedOn ?? "–"}</td>
            <td data-label={t("Status")} className="px-5 py-3"><StatusBadge status={v.status} label={v.status === "Claimed" ? t("Collected") : undefined} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const CSV: Record<Tab, { head: string[]; row: (r: any) => (string | number | null | undefined)[] }> = {
  bookings: {
    head: ["Booking", "Transaction", "Member", "Username", "Email", "Phone", "Court", "Sport", "Type", "Date", "Time", "Amount (RM)", "Payment", "Payment method", "Status", "Source", "Checked in", "Cancel reason"],
    row: (b: BookingRow) => [b.ref, b.txnID, titleCase(b.member), b.isGuest ? t("Guest") : b.username, b.email, b.phone, b.facility, t(b.sport), t(b.isMatch ? "Social match" : "Court"), b.isoDate, b.time.replace("–", "-"), b.amount.toFixed(2), t(b.paymentStatus), b.method, t(b.bookingStatus), t(b.source === "Counter" ? "Walk-in" : "Online"), b.checkedInAt, b.cancelReason],
  },
  matches: {
    head: ["Match", "Sport", "Level", "Host", "Court", "Date", "Time", "Players", "Max players", "Court fee (RM)", "Status"],
    row: (m: MatchRow) => [m.title, t(m.sport), t(m.level), titleCase(m.host), m.facility, m.date, `${m.time} - ${m.endTime}`, m.joined, m.total, m.courtTotal, t(m.status)],
  },
  vouchers: {
    head: ["Voucher", "Reward", "Member", "Username", "Points", "Exchanged on", "Collected on", "Status"],
    row: (v: VoucherRow) => [v.code, v.rewardName, titleCase(v.memberName), v.memberUsername, v.pointsSpent, v.claimedOn, v.collectedOn, t(v.status === "Claimed" ? "Collected" : v.status)],
  },
};
const TABS: { key: Tab; label: string; empty: string }[] = [
  { key: "bookings", label: "Bookings", empty: "No bookings in these dates" },
  { key: "matches", label: "Social matches", empty: "No social matches in these dates" },
  { key: "vouchers", label: "Vouchers", empty: "No vouchers in these dates" },
];

function Records({ range }: { range: Range }) {
  const [tab, setTab] = useState<Tab>("bookings");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ tab: Tab; rows: any[]; total: number; pages: number } | null>(null);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  const load = async (extra: Record<string, string>) => {
    const query = new URLSearchParams({ ...range, ...(tab === "bookings" && status ? { status } : {}), ...extra });
    const d = await (await apiFetch(`/admin/reports/${tab}?${query}`)).json();
    if (!d.success) throw new Error(d.message);
    return d;
  };

  useEffect(() => {
    let current = true; // ignore a slow answer for dates or a tab no longer shown
    setData(null);
    setError("");
    load({ page: String(page) })
      .then((d) => current && setData({ tab, rows: d.rows, total: d.total, pages: d.pages }))
      .catch(() => current && setError(t("Could not load the records.")));
    return () => { current = false; };
  }, [tab, status, page, range]); // eslint-disable-line react-hooks/exhaustive-deps

  const exportCsv = async () => {
    setExporting(true);
    setError("");
    try {
      const d = await load({ all: "1" }); // every record, not just this page
      downloadCsv(`finz-${tab}-${range.from}-to-${range.to}.csv`, CSV[tab].head.map((h) => t(h)), d.rows.map(CSV[tab].row));
    } catch {
      setError(t("Could not export the records."));
    }
    setExporting(false);
  };

  return (
    <Panel title={t("Records")} icon={FileText} bodyClassName=""
      action={<button onClick={exportCsv} disabled={exporting || !data?.total} className={`${btn.ghost} !py-2 text-sm`}><Download size={16} /> {t(exporting ? "Preparing..." : "Export CSV")}</button>}>
      <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row gap-3 md:items-center">
        <div className={seg.track}>
          {TABS.map((x) => <button key={x.key} onClick={() => { setTab(x.key); setPage(1); }} aria-pressed={tab === x.key} className={seg.item(tab === x.key)}>{t(x.label)}</button>)}
        </div>
        {tab === "bookings" && (
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label={t("Status")} className={`${inputCls} md:w-48`}>
            <option value="">{t("All statuses")}</option>
            <option value="paid">{t("Paid")}</option>
            <option value="refunded">{t("Refunded")}</option>
            <option value="cancelled">{t("Cancelled after payment")}</option>
            <option value="unpaid">{t("Never paid")}</option>
          </select>
        )}
        {data && <span className="md:ml-auto text-sm text-slate-500">{tn(data.total, "{n} record", "{n} records")}</span>}
      </div>
      {error && <div className="p-4"><Notice tone="error">{error}</Notice></div>}
      {!data ? !error && <Spinner /> : data.rows.length === 0 ? <EmptyState icon={FileText} title={t(TABS.find((x) => x.key === data.tab)!.empty)}>{t("Try other dates.")}</EmptyState> : (
        <>
          <div className="overflow-x-auto">
            {data.tab === "bookings" ? <BookingTable rows={data.rows} /> : data.tab === "matches" ? <MatchTable rows={data.rows} /> : <VoucherTable rows={data.rows} />}
          </div>
          {data.pages > 1 && (
            <div className="flex items-center justify-center gap-4 p-4 border-t border-slate-100">
              <button onClick={() => setPage(page - 1)} disabled={page <= 1} aria-label={t("Previous page")} className={`${btn.ghost} !px-3 !py-2`}><ChevronLeft size={18} /></button>
              <span className="text-sm text-slate-600">{t("Page {page} of {pages}", { page, pages: data.pages })}</span>
              <button onClick={() => setPage(page + 1)} disabled={page >= data.pages} aria-label={t("Next page")} className={`${btn.ghost} !px-3 !py-2`}><ChevronRight size={18} /></button>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

/* ---------- page ---------- */

export default function Reports() {
  const [range, setRange] = useState<Range>(() => presets()[1].range); // this month
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const valid = range.from !== "" && range.to !== "" && range.from <= range.to;

  useEffect(() => {
    if (!valid) return;
    let current = true;
    setData(null);
    setError("");
    apiFetch(`/admin/reports?${new URLSearchParams(range)}`).then((r) => r.json())
      .then((d) => current && (d.success ? setData(d) : setError(d.message || t("Could not load the report."))))
      .catch(() => current && setError(t("Failed to connect to the server.")));
    return () => { current = false; };
  }, [range, valid]);

  const pdf = async (mode: "download" | "print") => {
    setBusy(mode);
    setError("");
    try {
      await pdfFile(`/admin/reports/pdf?${new URLSearchParams(range)}`, `FINZ-Report-${range.from}-to-${range.to}.pdf`, mode, t("Could not create the report. Please try again."));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Could not create the report. Please try again."));
    }
    setBusy("");
  };

  const totals = data?.totals;
  return (
    <div className="space-y-6">
      <PageHeader title={t("Reports")} subtitle={valid && data ? data.label : undefined}
        actions={<>
          <button onClick={() => pdf("print")} disabled={!data || !valid || busy !== ""} className={btn.ghost}><Printer size={16} /> {t(busy === "print" ? "Preparing..." : "Print")}</button>
          <button onClick={() => pdf("download")} disabled={!data || !valid || busy !== ""} className={btn.primary}><Download size={16} /> {t(busy === "download" ? "Preparing..." : "Download PDF")}</button>
        </>} />

      <Panel bodyClassName="p-4">
        <div className="flex flex-col xl:flex-row gap-4 xl:items-center">
          <div className="flex flex-wrap gap-2">
            {presets().map((p) => {
              const on = p.range.from === range.from && p.range.to === range.to;
              return <button key={p.label} onClick={() => setRange(p.range)} aria-pressed={on} className={pill(on)}>{t(p.label)}</button>;
            })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 xl:ml-auto">
            {(["from", "to"] as const).map((k) => (
              <label key={k} className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                <span className="w-12 sm:w-auto shrink-0">{t(k === "from" ? "From" : "To")}</span>
                <DateInput value={range[k]} max={k === "from" ? range.to || undefined : undefined} min={k === "to" ? range.from || undefined : "2000-01-01"}
                  onChange={(e) => e.target.value && setRange({ ...range, [k]: e.target.value })} wrap="flex-1 sm:w-44" />
              </label>
            ))}
          </div>
        </div>
      </Panel>

      {!valid && <Notice tone="error">{t("The end date must be on or after the start date.")}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {valid && !data && !error && <Spinner />}

      {valid && data && totals && (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard tone="dark" label={t("Revenue")} icon={Wallet} value={<span className="text-2xl sm:text-3xl">{money(totals.revenue)}</span>} />
            <StatCard label={t("Paid bookings")} icon={CalendarCheck} value={totals.bookings} hint={tn(totals.matches, "{n} social match", "{n} social matches")} />
            <StatCard label={t("Refunded")} icon={Undo2} value={<span className="text-2xl sm:text-3xl">{money(totals.refunded)}</span>} hint={tn(totals.refundedCount, "{n} booking", "{n} bookings")} />
            <StatCard label={t("Cancelled")} icon={XCircle} value={totals.cancelled} hint={totals.kept > 0 ? t("{amount} not refunded", { amount: money(totals.kept) }) : undefined} />
          </div>

          <Panel title={t(data.chart.by === "day" ? "Revenue by day" : "Revenue by month")} icon={Wallet}>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.chart.bars} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                  <defs><BarGradient id="reportRevenue" color="#DC1F26" /></defs>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} minTickGap={12} tick={{ fill: "var(--chart-tick)", fontSize: 12 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick-muted)", fontSize: 12 }} />
                  <Tooltip cursor={{ fill: "rgba(220,31,38,.06)" }} contentStyle={tooltipStyle}
                    formatter={(v: number, _: string, item: any) => [`${money(v)} · ${tn(item.payload.bookings, "{n} booking", "{n} bookings")}`, t("Revenue")]} />
                  <Bar dataKey="revenue" fill="url(#reportRevenue)" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Breakdown title={t("By sport")} icon={Trophy} rows={data.bySport} />
            <Breakdown title={t("By court")} icon={MapPin} rows={data.byCourt} />
            <Breakdown title={t("Payment method")} icon={CreditCard} rows={data.byMethod} />
            <Breakdown title={t("Online and walk-in")} icon={Store} rows={data.bySource} />
          </div>

          <Records key={`${range.from}|${range.to}`} range={range} />
          <p className="text-sm text-slate-500">{t("Bookings count on the day they are played. Revenue leaves out cancelled and refunded bookings.")}</p>
        </>
      )}
    </div>
  );
}
