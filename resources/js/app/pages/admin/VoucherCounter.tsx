import { apiFetch } from "../../api";
import { useEffect, useRef, useState } from "react";
import { ScanLine, Search, CheckCircle, AlertCircle, Gift, User, Clock } from "lucide-react";
import { useConfirm } from "../../components/ConfirmDialog";
import { t, tr } from "../../i18n";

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
 * A USB / handheld barcode scanner works like a keyboard: it types the code and presses Enter.
 */
export default function VoucherCounter() {
  const [code, setCode] = useState("");
  const [voucher, setVoucher] = useState<CounterVoucher | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<CounterVoucher[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const [confirm, confirmDialog] = useConfirm();

  const loadRecent = () =>
    apiFetch("/counter/recent").then((r) => r.json()).then((d) => d.success && setRecent(d.vouchers)).catch(() => {});

  useEffect(() => { loadRecent(); inputRef.current?.focus(); }, []);

  const lookUp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setMessage(null);
    setVoucher(null);
    try {
      const res = await apiFetch(`/counter/vouchers/${encodeURIComponent(code.trim())}`);
      const data = await res.json();
      if (data.success) setVoucher(data.voucher);
      else setMessage({ type: "error", text: data.message || t("Voucher not found.") });
    } catch {
      setMessage({ type: "error", text: t("Failed to connect to the server.") });
    } finally {
      setBusy(false);
    }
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
      <div>
        <h2 className="font-display text-3xl md:text-4xl font-bold uppercase italic tracking-tight text-brand-dark flex items-center gap-2"><ScanLine className="text-brand-primary" /> {t("Voucher Counter")}</h2>
        <p className="text-slate-500 mt-1">{t("Scan the member's QR code or type their voucher code, then hand over the reward.")}</p>
      </div>

      <form onSubmit={lookUp} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <input ref={inputRef} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="FZ-XXXX-XXXX"
            className="w-full pl-10 pr-4 py-3 border border-slate-300 rounded-xl font-mono text-lg tracking-widest focus:ring-2 focus:ring-brand-primary focus:border-brand-primary" />
          <Search className="absolute left-3 top-3.5 text-slate-400" size={20} />
        </div>
        <button type="submit" disabled={busy || !code.trim()} className="px-6 py-3 bg-brand-primary hover:bg-brand-red-dark disabled:opacity-50 text-white rounded-xl font-bold">
          {t("Look Up")}
        </button>
      </form>

      {message && (
        <div className={`p-4 rounded-xl border flex items-start gap-2 text-sm font-medium ${
          message.type === "success" ? "bg-white border-brand-dark/15 border-l-4 border-l-brand-dark text-brand-dark" : "bg-red-50 border-red-200 text-red-700"
        }`}>
          {message.type === "success" ? <CheckCircle size={18} className="shrink-0" /> : <AlertCircle size={18} className="shrink-0" />}
          {message.text}
        </div>
      )}

      {voucher && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-6 flex flex-wrap items-start justify-between gap-4 border-b border-slate-100">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400">{t(voucher.category)}</p>
              <h3 className="text-2xl font-bold text-slate-800 flex items-center gap-2"><Gift className="text-brand-primary" size={22} /> {voucher.rewardName}</h3>
              {voucher.description && <p className="text-slate-500 text-sm mt-1">{voucher.description}</p>}
            </div>
            <span className={`px-3 py-1 rounded-full text-sm font-bold ${statusStyle(voucher.status)}`}>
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
              <button onClick={handOver} disabled={busy} className="w-full py-3 bg-brand-primary hover:bg-brand-red-dark text-white rounded-xl font-bold text-lg shadow-md shadow-brand-primary/25">
                {busy ? t("Saving...") : t("Hand Over & Mark Collected")}
              </button>
            </div>
          )}
        </div>
      )}

      <div>
        <h3 className="font-bold text-slate-800 mb-3">{t("Collected Today")}</h3>
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100">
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
      {confirmDialog}
    </div>
  );
}
