import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router";
import QRCode from "qrcode";
import { QrCode, Smartphone, Clock, Loader2, AlertTriangle, XCircle, CheckCircle2 } from "lucide-react";
import { apiFetch } from "../api";
import { useConfirm } from "./ConfirmDialog";
import { Notice } from "./brand";
import { t, tn, tr } from "../i18n";

export type DuitNowPayment = {
  status: "Pending" | "Paid" | "Expired" | "Cancelled";
  purpose: "Booking" | "Match";
  amount: string;
  currency: string;
  txnID: string;
  bookingIDs: string[];
  courts: string[];
  date: string | null;
  time: string | null;
  matchID: number | null;
  gateway: "DuitNow";
  simulated: boolean;
  qrPayload: string | null;
  providerRef: string | null;
  expiresAt: string | null;
};

const POLL_MS = 3000;

/**
 * Shows the dynamic DuitNow QR for a reserved booking and waits for the provider's webhook.
 * Status is polled from our own server (which only trusts the verified webhook), and the page
 * moves to the success screen automatically once the payment is confirmed.
 */
export default function DuitNowCheckout({ txnID, initial }: { txnID: string; initial?: DuitNowPayment }) {
  const navigate = useNavigate();
  const [confirm, confirmDialog] = useConfirm();
  const [payment, setPayment] = useState<DuitNowPayment | null>(initial ?? null);
  const [qrImage, setQrImage] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const stopped = useRef(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch(`/payments/duitnow/${encodeURIComponent(txnID)}`);
      const data = await res.json();
      if (data.success) setPayment(data.payment);
      else setError(data.message || t("Payment not found."));
    } catch {
      /* network blip: keep polling */
    }
  }, [txnID]);

  // Poll while pending
  useEffect(() => {
    stopped.current = false;
    load();
    const poll = setInterval(() => { if (!stopped.current) load(); }, POLL_MS);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => { stopped.current = true; clearInterval(poll); clearInterval(clock); };
  }, [load]);

  // Render the QR image
  useEffect(() => {
    if (!payment?.qrPayload) { setQrImage(null); return; }
    QRCode.toDataURL(payment.qrPayload, { errorCorrectionLevel: "M", margin: 1, width: 320, color: { dark: "#121216", light: "#FFFFFF" } })
      .then(setQrImage).catch(() => setQrImage(null));
  }, [payment?.qrPayload]);

  // Paid -> success page (same receipt flow as card payments)
  useEffect(() => {
    if (payment?.status === "Paid") {
      stopped.current = true;
      const timer = setTimeout(() => navigate(`/user/payment/success?txn=${encodeURIComponent(payment.txnID)}&gateway=duitnow`, { replace: true }), 1200);
      return () => clearTimeout(timer);
    }
    if (payment && payment.status !== "Pending") stopped.current = true;
  }, [payment, navigate]);

  const cancel = async () => {
    if (!(await confirm({ title: t("Cancel this payment?"), message: <p>{tn(payment?.courts.length ?? 1, "Your reserved court will be released. Don't scan the QR after cancelling.", "Your reserved courts will be released. Don't scan the QR after cancelling.")}</p>, confirmText: t("Cancel Payment"), cancelText: t("Keep Paying"), tone: "danger" }))) return;
    setBusy(true);
    const res = await apiFetch(`/payments/duitnow/${encodeURIComponent(txnID)}/cancel`, { method: "POST" }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    if (data?.payment) setPayment(data.payment);
    setBusy(false);
  };

  const simulate = async () => {
    if (!(await confirm({
      title: t("Confirm your payment?"),
      message: <p>{tr("Confirm payment of {amount} for booking {ref}.", { amount: <strong>RM {payment?.amount}</strong>, ref: <strong>{payment?.txnID}</strong> })}</p>,
      confirmText: t("Confirm Payment"),
      tone: "payment",
    }))) return;
    setBusy(true);
    setError("");
    const res = await apiFetch(`/payments/duitnow/${encodeURIComponent(txnID)}/simulate`, { method: "POST" }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    if (!data?.success) setError(data?.message || t("Payment could not be confirmed. Please try again."));
    await load();
    setBusy(false);
  };

  if (!payment) {
    return error ? <Notice tone="error">{error}</Notice> : <div className="flex items-center justify-center gap-2 py-16 text-slate-500"><Loader2 className="animate-spin" size={20} /> {t("Preparing your DuitNow QR...")}</div>;
  }

  const secondsLeft = payment.expiresAt ? Math.max(0, Math.floor((new Date(payment.expiresAt).getTime() - now) / 1000)) : 0;
  const mmss = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(secondsLeft % 60).padStart(2, "0")}`;
  const pending = payment.status === "Pending";

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
      {/* Header */}
      <div className="bg-carbon text-white px-6 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-brand-primary flex items-center justify-center"><QrCode size={22} /></div>
          <div>
            <p className="font-display text-2xl font-bold uppercase italic leading-none">DuitNow QR</p>
            <p className="text-xs text-white/60 mt-1">{t("Scan with any Malaysian banking app or supported e-wallet")}</p>
          </div>
        </div>
        {pending && (
          <div className={`text-right ${secondsLeft < 120 ? "text-amber-300" : "text-white"}`}>
            <p className="text-[10px] uppercase tracking-widest text-white/50">{t("Expires in")}</p>
            <p className="font-display text-2xl font-bold flex items-center gap-1"><Clock size={16} /> {mmss}</p>
          </div>
        )}
      </div>

      <div className="p-6 grid md:grid-cols-[auto_1fr] gap-6 items-start">
        {/* QR */}
        <div className="mx-auto">
          <div className={`relative w-64 h-64 rounded-2xl border-4 ${pending ? "border-brand-primary" : "border-slate-200"} bg-white p-2 flex items-center justify-center`}>
            {pending && qrImage ? (
              <img src={qrImage} alt={t("DuitNow QR code")} className="w-full h-full" />
            ) : payment.status === "Paid" ? (
              <div className="text-center text-brand-dark"><CheckCircle2 size={64} className="mx-auto text-brand-primary" /><p className="font-display text-2xl font-bold uppercase mt-2">{t("Paid")}</p></div>
            ) : pending ? (
              <Loader2 className="animate-spin text-slate-400" size={32} />
            ) : (
              <div className="text-center text-slate-500"><XCircle size={56} className="mx-auto text-slate-300" /><p className="font-semibold mt-2">{t(payment.status === "Expired" ? "QR expired" : "QR cancelled")}</p></div>
            )}
          </div>
          {pending && (
            <p className="mt-3 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
              <Loader2 size={14} className="animate-spin" /> {t("Waiting for payment...")}
            </p>
          )}
        </div>

        {/* Details */}
        <div className="space-y-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">{t("Amount to pay")}</p>
            <p className="font-display text-5xl font-bold text-brand-primary leading-none mt-1">RM {payment.amount}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div><dt className="text-xs text-slate-500">{t("Booking reference")}</dt><dd className="font-mono font-semibold text-slate-800">{payment.txnID}</dd></div>
            <div><dt className="text-xs text-slate-500">{tn(payment.bookingIDs.length, "Booking ID", "Booking IDs")}</dt><dd className="font-mono font-semibold text-slate-800">{payment.bookingIDs.join(", ")}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-slate-500">{tn(payment.courts.length, "Court", "Courts")}</dt><dd className="font-semibold text-slate-800">{payment.courts.join(", ")}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-slate-500">{t("Session")}</dt><dd className="font-semibold text-slate-800">{payment.date}, {payment.time}</dd></div>
          </dl>

          {pending && (
            <ol className="text-sm text-slate-600 space-y-1.5 bg-brand-cream rounded-xl p-4">
              <li className="flex gap-2"><Smartphone size={16} className="shrink-0 mt-0.5 text-brand-primary" /> {tr("Open your banking app or e-wallet and choose {option}.", { option: <strong>Scan / DuitNow QR</strong> })}</li>
              <li className="pl-6">{tr("Check the amount is {amount} and the reference is {ref}, then confirm.", { amount: <strong>RM {payment.amount}</strong>, ref: <strong>{payment.txnID}</strong> })}</li>
              <li className="pl-6">{t("This page updates by itself. Don't close it until you see the confirmation.")}</li>
            </ol>
          )}

          {payment.status === "Paid" && <Notice tone="success">{t("Payment confirmed. Taking you to your booking...")}</Notice>}
          {payment.status === "Expired" && <Notice tone="error">{t("This QR expired before payment was received, so the court was released. If you already paid, contact the counter with reference {ref}.", { ref: payment.txnID })}</Notice>}
          {payment.status === "Cancelled" && <Notice tone="error">{t("Payment cancelled. Your court was released.")}</Notice>}
          {error && <Notice tone="error">{error}</Notice>}

          <div className="flex flex-wrap gap-2 pt-1">
            {pending && (
              <button onClick={cancel} disabled={busy} className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-50">{t("Cancel payment")}</button>
            )}
            {pending && payment.simulated && (
              <button onClick={simulate} disabled={busy} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-red-dark text-white font-semibold disabled:opacity-50">
                <CheckCircle2 size={16} /> {t("Confirm Payment")}
              </button>
            )}
            {!pending && payment.status !== "Paid" && (
              <Link to={payment.purpose === "Match" ? "/user/matches/create" : "/user/booking"} className="px-5 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-red-dark text-white font-semibold">{t("Book again")}</Link>
            )}
          </div>
          {pending && (
            <p className="text-xs text-slate-400 flex items-start gap-1.5"><AlertTriangle size={13} className="shrink-0 mt-0.5" /> {t("Pay only once. The court is held until the timer runs out.")}</p>
          )}
        </div>
      </div>
      {confirmDialog}
    </div>
  );
}
