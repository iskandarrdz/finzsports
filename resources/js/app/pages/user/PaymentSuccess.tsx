import { apiFetch } from "../../api";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { CheckCircle, ArrowRight, Clock, AlertCircle, Users, Download } from "lucide-react";
import { receipt } from "../../receipts";
import { KindTag } from "../../components/brand";
import { t, tn } from "../../i18n";

type PaymentInfo = {
  status: "Pending" | "Paid" | "Expired" | "Cancelled";
  purpose: "Booking" | "Match";
  amount: string;
  currency: string;
  txnID: string;
  paidAt: string | null;
  pointsEarned: number;
  bookingIDs: string[];
  courts: string[];
  date: string | null;
  time: string | null;
  matchID: number | null;
};

/** Stripe redirects here after payment: /user/payment/success?session_id=cs_... */
export default function PaymentSuccess() {
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const duitnowTxn = params.get("gateway") === "duitnow" ? params.get("txn") : null; // DuitNow QR payments

  const [payment, setPayment] = useState<PaymentInfo | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);

  // The server asks Stripe directly whether this session was paid
  const check = useCallback(async () => {
    if (duitnowTxn) {
      // DuitNow: status was set by the provider's verified webhook; just read it
      setChecking(true);
      try {
        const res = await apiFetch(`/payments/duitnow/${encodeURIComponent(duitnowTxn)}`);
        const data = await res.json();
        if (data.payment) setPayment(data.payment);
        else setError(data.message || t("We couldn't find this payment."));
      } catch {
        setError(t("Could not load the payment. Please refresh the page."));
      } finally {
        setChecking(false);
      }
      return;
    }
    if (!sessionId) { setError(t("Missing payment reference.")); setChecking(false); return; }
    setChecking(true);
    setError("");
    try {
      const res = await apiFetch("/payments/confirm", { method: "POST", body: JSON.stringify({ sessionId }) });
      const data = await res.json();
      if (data.payment) setPayment(data.payment);
      else setError(data.message || t("We couldn't find this payment."));
    } catch {
      setError(t("Could not confirm the payment. Please refresh the page."));
    } finally {
      setChecking(false);
    }
  }, [sessionId, duitnowTxn]);

  useEffect(() => { check(); }, [check]);

  if (checking && !payment) {
    return <div className="max-w-2xl mx-auto text-center py-24 text-slate-500">{t(duitnowTxn ? "Loading your payment..." : "Confirming your payment with Stripe...")}</div>;
  }

  if (error || !payment) {
    return (
      <div className="max-w-2xl mx-auto text-center py-16 space-y-4">
        <AlertCircle size={48} className="mx-auto text-red-400" />
        <p className="text-slate-700 font-medium">{error}</p>
        <Link to="/user/my-bookings" className="inline-block px-6 py-3 bg-brand-primary text-white rounded-xl font-bold">{t("View My Bookings")}</Link>
      </div>
    );
  }

  if (payment.status === "Pending") {
    return (
      <div className="max-w-2xl mx-auto text-center py-16 space-y-4">
        <Clock size={48} className="mx-auto text-amber-500" />
        <h2 className="font-display text-3xl md:text-4xl font-bold uppercase italic tracking-tight text-brand-dark">{t("Payment is still processing")}</h2>
        <p className="text-slate-600">{t("Your court is held while Stripe confirms the payment. This usually takes a few seconds.")}</p>
        <button onClick={check} disabled={checking} className="px-6 py-3 bg-brand-primary text-white rounded-xl font-bold">
          {checking ? t("Checking...") : t("Check Again")}
        </button>
      </div>
    );
  }

  if (payment.status !== "Paid") {
    return (
      <div className="max-w-2xl mx-auto text-center py-16 space-y-4">
        <AlertCircle size={48} className="mx-auto text-red-400" />
        <h2 className="font-display text-3xl md:text-4xl font-bold uppercase italic tracking-tight text-brand-dark">{t("Payment not completed")}</h2>
        <p className="text-slate-600">{t(payment.status === "Expired" ? "This checkout expired, so the court was released and you were not charged." : "This checkout was cancelled, so the court was released and you were not charged.")}</p>
        <Link to={payment.purpose === "Match" ? "/user/matches/create" : "/user/booking"} className="inline-block px-6 py-3 bg-brand-primary text-white rounded-xl font-bold">{t("Try Again")}</Link>
      </div>
    );
  }

  const isMatch = payment.purpose === "Match";

  return (
    <div className="max-w-2xl mx-auto text-center py-12 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className={`w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-4 shadow-inner ${isMatch ? "bg-match-soft text-match" : "bg-brand-primary/10 text-brand-primary"}`}>
        <CheckCircle size={48} />
      </div>
      <KindTag kind={isMatch ? "match" : "court"} solid className="mb-3" />

      <h2 className="font-display text-4xl font-bold uppercase italic text-brand-dark mb-2">{t("Payment Successful!")}</h2>
      <p className="text-slate-600 mb-8 text-lg">
        {t(payment.purpose === "Match" ? "Your court is booked and your match is now open for players." : "Your booking is confirmed.")}
      </p>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 max-w-md mx-auto text-left mb-8 relative overflow-hidden">
        <div className={`absolute top-0 left-0 w-full h-2 ${isMatch ? "bg-match" : "bg-brand-primary"}`}></div>
        <div className="space-y-4 pt-2 text-sm">
          {[
            [t("Amount Paid"), `${payment.currency} ${payment.amount}`],
            [tn(payment.courts.length, "Court", "Courts"), payment.courts.join(", ")],
            [t("Date & Time"), `${payment.date}, ${payment.time}`],
            [t("Transaction ID"), payment.txnID],
            [tn(payment.bookingIDs.length, "Booking ID", "Booking IDs"), payment.bookingIDs.join(", ")],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between items-start gap-4 border-b border-slate-100 pb-3">
              <span className="text-slate-500 shrink-0">{label}</span>
              <span className="font-medium text-slate-800 text-right">{value}</span>
            </div>
          ))}
          <div className="flex justify-between items-center">
            <span className="text-slate-500">{t("Points Earned")}</span>
            <span className="text-brand-primary font-bold">+{t("{n} pts", { n: payment.pointsEarned })}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row justify-center gap-4">
        <button onClick={() => receipt(payment.txnID, "download").catch((e) => alert(e.message))}
          className="flex items-center justify-center gap-2 px-6 py-3 border border-slate-300 text-slate-700 rounded-xl font-medium hover:bg-slate-50">
          <Download size={18} /> {t("Receipt (PDF)")}
        </button>
        {payment.matchID && (
          <Link to={`/user/matches/${payment.matchID}`} className="flex items-center justify-center gap-2 px-6 py-3 bg-match hover:bg-match-dark text-white rounded-xl font-bold shadow-md shadow-match/25">
            <Users size={18} /> {t("View Match")}
          </Link>
        )}
        <Link to="/user/my-bookings" className={isMatch ? "flex items-center justify-center gap-2 px-6 py-3 border border-slate-300 text-slate-700 rounded-xl font-medium hover:bg-slate-50" : "flex items-center justify-center gap-2 px-6 py-3 bg-brand-primary text-white rounded-xl font-bold hover:bg-brand-red-dark shadow-md"}>
          {t("View Bookings")} <ArrowRight size={18} />
        </Link>
      </div>
    </div>
  );
}
