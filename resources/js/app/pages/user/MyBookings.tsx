import { apiFetch } from "../../api";
import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router";
import { Search, CalendarX, CalendarCheck, Users, ArrowRight, Clock, Download, Printer, FileText, Loader2 } from "lucide-react";
import { PageHeader, Panel, StatusBadge, EmptyState, Spinner, KindTag, KIND, Notice, sportIcon, money, btn, inputCls, seg } from "../../components/brand";
import { receipt } from "../../receipts";
import { t, tn } from "../../i18n";

/** Bookings that were paid have an official receipt (refunded ones get a "Refunded" receipt). */
const HAS_RECEIPT = ["Confirmed", "In Progress", "Completed", "Refunded"];

type Booking = {
  id: string;
  facility: string;
  sport: string;
  date: string;
  dateISO: string;
  time: string;
  amount: number;
  status: "Confirmed" | "Pending" | "In Progress" | "Completed" | "Cancelled" | "Refunded";
  type: "Court" | "Match";
  matchID: number | null;
  matchTitle: string | null;
  matchStatus: string | null;
  txnID: string | null;
  startsAt: string;
  upcoming: boolean;
  cancelReason: string | null;
};

const WHEN = [
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
  { key: "all", label: "All" },
] as const;

export default function MyBookings() {
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState("");
  const [when, setWhen] = useState<"upcoming" | "past" | "all">("upcoming");
  const [type, setType] = useState<"all" | "Court" | "Match">("all");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null); // "<txn|all>:<mode>" while a PDF is being made
  const [receiptError, setReceiptError] = useState("");

  const getReceipt = async (txnID: string | null, mode: "download" | "print") => {
    setBusy(`${txnID ?? "all"}:${mode}`);
    setReceiptError("");
    try {
      await receipt(txnID, mode);
    } catch (e) {
      setReceiptError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const paidCount = (bookings ?? []).filter((b) => b.txnID && HAS_RECEIPT.includes(b.status)).length;

  useEffect(() => {
    apiFetch("/bookings").then((r) => r.json())
      .then((d) => d.success ? setBookings(d.bookings) : (setError(d.message || t("Failed to load bookings.")), setBookings([])))
      .catch(() => { setError(t("Failed to load bookings from the server.")); setBookings([]); });
  }, []);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (bookings ?? []).filter((b) =>
      (when === "all" || (when === "upcoming" ? b.upcoming && b.status !== "Cancelled" && b.status !== "Refunded" : !b.upcoming || b.status === "Cancelled" || b.status === "Refunded")) &&
      (type === "all" || b.type === type) &&
      (!s || [b.id, b.facility, b.sport, b.matchTitle ?? "", b.txnID ?? ""].some((v) => v.toLowerCase().includes(s)))
    ).sort((a, b) => when === "upcoming" ? a.startsAt.localeCompare(b.startsAt) : 0);
  }, [bookings, when, type, q]);

  const count = (kind: "Court" | "Match") => (bookings ?? []).filter((b) => b.type === kind).length;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <PageHeader title={t("My Bookings")}
        actions={<>
          <Link to="/user/booking" className={btn.primary}><CalendarCheck size={17} /> {t("Book a Court")}</Link>
          <Link to="/user/matches/create" className={btn.match}><Users size={17} /> {t("Host a Match")}</Link>
        </>} />

      {/* Receipts for all paid courts */}
      <div className="bg-carbon hero-3d rounded-2xl p-5 text-white flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-brand-primary chip-3d flex items-center justify-center shrink-0"><FileText size={22} /></div>
        <div className="flex-1 flex items-baseline gap-3">
          <p className="font-display text-2xl font-bold uppercase italic">{t("Receipts")}</p>
          <span className="font-display text-2xl font-bold text-white/50">{paidCount}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button disabled={!paidCount || !!busy} onClick={() => getReceipt(null, "print")}
            className={`${btn.glass} px-4 text-sm disabled:opacity-50`}>
            {busy === "all:print" ? <Loader2 size={16} className="animate-spin" /> : <Printer size={16} />} {t("Print all")}
          </button>
          <button disabled={!paidCount || !!busy} onClick={() => getReceipt(null, "download")}
            className={`${btn.primary} px-4 text-sm disabled:opacity-50`}>
            {busy === "all:download" ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} {t("Download all (PDF)")}
          </button>
        </div>
      </div>
      {receiptError && <Notice tone="error">{receiptError}</Notice>}

      {/* Legend / type filter */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {(["Court", "Match"] as const).map((kind) => {
          const k = KIND[kind === "Court" ? "court" : "match"];
          const active = type === kind;
          return (
            <button key={kind} onClick={() => setType(active ? "all" : kind)}
              className={`surface-3d lift-3d flex items-center gap-4 p-4 rounded-2xl border-2 text-left bg-white ${active ? (kind === "Court" ? "!border-brand-primary" : "!border-match") : ""}`}>
              <div className={`w-12 h-12 rounded-xl ${k.bg} chip-3d text-white flex items-center justify-center shrink-0`}><k.icon size={22} /></div>
              <p className={`flex-1 font-display text-xl font-bold uppercase ${k.text}`}>{t(kind === "Court" ? "Court Bookings" : "Social Matches")}</p>
              <span className="font-display text-4xl font-bold text-brand-dark num-3d">{bookings ? count(kind) : "–"}</span>
            </button>
          );
        })}
      </div>

      <Panel bodyClassName="">
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row gap-3 md:items-center">
          <div className={`${seg.track} shrink-0`}>
            {WHEN.map((w) => (
              <button key={w.key} onClick={() => setWhen(w.key)}
                className={seg.item(when === w.key)}>{t(w.label)}</button>
            ))}
          </div>
          <div className="relative flex-1 max-w-md">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search court, match name, BKG- or TXN- ref...")} className={`${inputCls} pl-10`} />
          </div>
          {type !== "all" && (
            <button onClick={() => setType("all")} className="text-sm font-semibold text-slate-500 hover:text-brand-dark">{t("Show all types ×")}</button>
          )}
        </div>

        {!bookings ? <Spinner label={t("Loading bookings...")} />
          : error ? <p className="text-center py-12 text-red-600">{error}</p>
          : shown.length === 0 ? (
            <EmptyState icon={CalendarX} title={t(bookings.length === 0 ? "No bookings yet" : "Nothing here")}>
              {bookings.length === 0 ? <Link to="/user/booking" className="font-semibold text-brand-primary">{t("Book your first court →")}</Link> : t("Try another tab or filter.")}
            </EmptyState>
          ) : (
            <ul className="divide-y divide-slate-100">
              {shown.map((b) => {
                const isMatch = b.type === "Match";
                const k = KIND[isMatch ? "match" : "court"];
                const Icon = sportIcon(b.sport);
                const body = (
                  <>
                    <div className={`w-12 h-12 rounded-xl ${k.bg} chip-3d text-white flex items-center justify-center shrink-0`}><Icon size={22} /></div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <KindTag kind={isMatch ? "match" : "court"} />
                        <span className="font-mono text-[11px] text-slate-400">{b.id}</span>
                      </div>
                      <p className="font-semibold text-slate-800 mt-1 break-words sm:truncate">
                        {isMatch && b.matchID
                          ? <><Link to={`/user/matches/${b.matchID}`} className="font-display text-lg uppercase italic text-match hover:underline">{b.matchTitle}</Link> <span className="text-slate-400 font-normal">· {b.facility}</span></>
                          : b.facility}
                      </p>
                      <p className="text-sm text-slate-500 flex items-center gap-1.5"><Clock size={13} className="shrink-0" /> {b.date} · {b.time}</p>
                      {b.cancelReason && <p className="text-xs text-red-700 mt-1">{t("Cancelled by the sport centre: {reason}", { reason: b.cancelReason })}</p>}
                    </div>
                    {/* On phones the price, status and receipt buttons get their own line */}
                    <div className="w-full sm:w-auto pl-[60px] sm:pl-0 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                      <div className="flex items-center gap-3 sm:block sm:text-right shrink-0 sm:space-y-1">
                        <p className="font-display text-xl font-bold text-brand-dark num-3d">{money(b.amount)}</p>
                        <StatusBadge status={b.status} label={b.status === "Pending" ? t("Awaiting payment") : undefined} />
                      </div>
                      <div className="flex sm:flex-col gap-1 shrink-0 sm:w-[76px] justify-end">
                        {b.txnID && HAS_RECEIPT.includes(b.status) ? (
                          <>
                            <button onClick={() => getReceipt(b.txnID, "download")} disabled={!!busy} title={t("Download receipt (PDF)")}
                              className="inline-flex items-center justify-center gap-1 px-2 py-2 lg:py-1 rounded-lg text-xs font-semibold text-slate-600 hover:text-brand-primary hover:bg-brand-primary/10 disabled:opacity-50">
                              {busy === `${b.txnID}:download` ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} PDF
                            </button>
                            <button onClick={() => getReceipt(b.txnID, "print")} disabled={!!busy} title={t("Print receipt")}
                              className="inline-flex items-center justify-center gap-1 px-2 py-2 lg:py-1 rounded-lg text-xs font-semibold text-slate-600 hover:text-brand-dark hover:bg-slate-100 disabled:opacity-50">
                              {busy === `${b.txnID}:print` ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />} {t("Print")}
                            </button>
                          </>
                        ) : isMatch && b.matchID ? (
                          <Link to={`/user/matches/${b.matchID}`} className="inline-flex items-center justify-center gap-1 px-2 py-2 lg:py-1 rounded-lg text-xs font-semibold text-match hover:bg-match-soft">{t("View")} <ArrowRight size={13} /></Link>
                        ) : null}
                      </div>
                    </div>
                  </>
                );
                const cls = `flex flex-wrap sm:flex-nowrap items-start sm:items-center gap-x-3 sm:gap-x-4 gap-y-2 px-4 sm:px-5 py-4 border-l-4 ${isMatch ? "border-l-match hover:bg-match-soft/40" : "border-l-brand-primary hover:bg-slate-50"} transition-colors`;
                return <li key={b.id} className={cls}>{body}</li>;
              })}
            </ul>
          )}

        {bookings && bookings.length > 0 && (
          <div className="px-5 py-3 border-t border-slate-100 text-sm text-slate-500 bg-slate-50 inset-3d">
            {tn(bookings.length, "Showing {shown} of {n} booking.", "Showing {shown} of {n} bookings.", { shown: shown.length })} {t("Bookings are non-refundable once paid.")}
          </div>
        )}
      </Panel>
    </div>
  );
}
