import { apiFetch } from "../../api";
import { useEffect, useRef, useState } from "react";
import { Camera, ScanLine, Search, CheckCircle, Gift, User, Clock } from "lucide-react";
import { useConfirm } from "../../components/ConfirmDialog";
import { t, tr } from "../../i18n";
import { PageHeader, Notice, btn, inputCls } from "../../components/brand";
import { QrScanner } from "../../components/QrScanner";

/** The voucher QR holds just its code, e.g. FZ-K7M3-Q9TP. */
const VOUCHER_CODE = /^FZ-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

type CounterVoucher = {
  code: string;
  rewardName: string;
  description: string | null;
  category: string;
  status: "Active" | "Claimed" | "Expired";
  claimedOn: string;
  expiresOn: string;
  collectedOn: string | null;
  memberName: string | null;
  memberUsername: string | null;
};

/**
 * Sport centre counter: scan or type a member's voucher code, check it, and hand over the reward.
 * "Scan QR" uses this device's camera. A USB / handheld barcode scanner works too: it acts like a
 * keyboard, typing the code and pressing Enter.
 */
export default function VoucherCounter() {
  const [code, setCode] = useState("");
  const [voucher, setVoucher] = useState<CounterVoucher | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [recent, setRecent] = useState<CounterVoucher[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const [confirm, confirmDialog] = useConfirm();

  const loadRecent = () =>
    apiFetch("/counter/recent").then((r) => r.json()).then((d) => d.success && setRecent(d.vouchers)).catch(() => {});

  useEffect(() => { loadRecent(); inputRef.current?.focus(); }, []);

  const lookUp = async (wanted: string) => {
    if (!wanted.trim()) return;
    setBusy(true);
    setMessage(null);
    setVoucher(null);
    try {
      const res = await apiFetch(`/counter/vouchers/${encodeURIComponent(wanted.trim())}`);
      const data = await res.json();
      if (data.success) setVoucher(data.voucher);
      else setMessage({ type: "error", text: data.message || t("Voucher not found.") });
    } catch {
      setMessage({ type: "error", text: t("Failed to connect to the server.") });
    } finally {
      setBusy(false);
    }
  };

  /** A scan only looks the voucher up; staff still check the member and confirm before it is used. */
  const onScan = (text: string) => {
    const scanned = text.toUpperCase();
    if (!VOUCHER_CODE.test(scanned)) return t("That is not a FINZ voucher. Scan the QR code in the member's My Vouchers.");
    setScanning(false);
    setCode(scanned);
    lookUp(scanned);
    return null;
  };

  const handOver = async () => {
    if (!voucher) return;

    // Double confirmation: check the member, then hand over (a voucher can only be used once)
    const ok = await confirm([
      {
        title: t("Check the member"),
        message: <p>{tr("Is this voucher being presented by {member} ({username})?", { member: <strong>{voucher.memberName}</strong>, username: voucher.memberUsername })}</p>,
        confirmText: t("Yes, it's them"),
      },
      {
        title: t("Hand over \"{reward}\"?", { reward: voucher.rewardName }),
        message: <p>{tr("The voucher {code} will be marked as collected and cannot be used again.", { code: <span className="font-mono">{voucher.code}</span> })}</p>,
        confirmText: t("Mark Collected"),
        tone: "payment",
      },
    ]);
    if (!ok) return;

    setBusy(true);
    setMessage(null);
    try {
      const res = await apiFetch(`/counter/vouchers/${encodeURIComponent(voucher.code)}/claim`, { method: "POST" });
      const data = await res.json();
      setMessage({ type: data.success ? "success" : "error", text: data.message });
      if (data.voucher) setVoucher(data.voucher);
      if (data.success) {
        loadRecent();
        setCode("");
        inputRef.current?.focus();
      }
    } catch {
      setMessage({ type: "error", text: t("Failed to connect to the server.") });
    } finally {
      setBusy(false);
    }
  };

  const statusStyle = (s: string) =>
    s === "Active" ? "bg-brand-dark text-white" : s === "Claimed" ? "bg-slate-200 text-slate-700" : "bg-red-100 text-red-700";

  return (
    <div className="max-w-4xl space-y-8">
      <PageHeader title={t("Voucher Counter")} />

      <form onSubmit={(e) => { e.preventDefault(); lookUp(code); }} className="surface-3d bg-white p-6 rounded-2xl flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <input ref={inputRef} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="FZ-XXXX-XXXX"
            className={`${inputCls} pl-12 py-3.5 font-mono !text-xl tracking-widest`} />
          <ScanLine className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-primary" size={22} />
        </div>
        <button type="submit" disabled={busy || !code.trim()} className={`${btn.primary} px-6 py-3 font-bold`}>
          <Search size={18} />
          {t("Look Up")}
        </button>
        <button type="button" onClick={() => setScanning(true)} disabled={busy} className={`${btn.dark} px-6 py-3 font-bold`}>
          <Camera size={18} />
          {t("Scan QR")}
        </button>
      </form>

      {message && (
        <Notice tone={message.type}>{message.text}</Notice>
      )}

      {voucher && (
        <div className="surface-3d bg-white rounded-2xl overflow-hidden">
          <div className="p-6 flex flex-wrap items-start justify-between gap-4 border-b border-slate-100">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400">{t(voucher.category)}</p>
              <h3 className="font-display text-3xl font-bold uppercase italic text-brand-dark flex items-center gap-3"><span className="w-11 h-11 rounded-xl bg-brand-primary text-white chip-3d flex items-center justify-center"><Gift size={22} /></span> {voucher.rewardName}</h3>
              {voucher.description && <p className="text-slate-500 text-sm mt-1">{voucher.description}</p>}
            </div>
            <span className={`px-3 py-1 rounded-full text-sm font-bold chip-3d ${statusStyle(voucher.status)}`}>
              {t(voucher.status === "Active" ? "Valid" : voucher.status === "Claimed" ? "Already collected" : "Expired")}
            </span>
          </div>
          <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="flex items-center gap-2"><User size={16} className="text-slate-400" /> <span className="text-slate-500">{t("Member:")}</span> <span className="font-semibold">{voucher.memberName} ({voucher.memberUsername})</span></div>
            <div className="flex items-center gap-2"><span className="text-slate-500">{t("Code:")}</span> <span className="font-mono font-semibold">{voucher.code}</span></div>
            <div className="flex items-center gap-2"><Clock size={16} className="text-slate-400" /> <span className="text-slate-500">{t("Valid until:")}</span> <span className="font-semibold">{voucher.expiresOn}</span></div>
            {voucher.collectedOn && <div className="flex items-center gap-2"><CheckCircle size={16} className="text-slate-400" /> <span className="text-slate-500">{t("Collected:")}</span> <span className="font-semibold">{voucher.collectedOn}</span></div>}
          </div>
          {voucher.status === "Active" && (
            <div className="p-6 pt-0">
              <button onClick={handOver} disabled={busy} className={`${btn.primary} w-full py-3.5 font-display text-xl font-bold uppercase italic tracking-wide`}>
                {busy ? t("Saving...") : t("Hand Over & Mark Collected")}
              </button>
            </div>
          )}
        </div>
      )}

      <div>
        <h3 className="font-display text-xl font-bold uppercase tracking-wide text-brand-dark mb-3">{t("Collected Today")}</h3>
        <div className="surface-3d bg-white rounded-2xl divide-y divide-slate-100">
          {recent.length === 0 ? (
            <p className="p-5 text-sm text-slate-500 text-center">{t("No vouchers collected yet today.")}</p>
          ) : recent.map((v) => (
            <div key={v.code} className="p-4 flex flex-wrap justify-between gap-2 text-sm">
              <div>
                <p className="font-semibold text-slate-800">{v.rewardName}</p>
                <p className="text-slate-500">{v.memberName} · <span className="font-mono">{v.code}</span></p>
              </div>
              <span className="text-slate-500">{v.collectedOn}</span>
            </div>
          ))}
        </div>
      </div>
      {scanning && (
        <QrScanner title={t("Scan voucher")} hint={t("Point the camera at the QR code on the member's phone.")}
          onScan={onScan} onClose={() => setScanning(false)} />
      )}
      {confirmDialog}
    </div>
  );
}
