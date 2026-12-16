import { apiFetch } from "../../api";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { XCircle, CheckCircle } from "lucide-react";
import { t } from "../../i18n";
import { Spinner, btn } from "../../components/brand";

/** Stripe sends members here when they leave checkout without paying: /user/payment/cancelled?session_id=cs_... */
export default function PaymentCancelled() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const [state, setState] = useState<"working" | "cancelled" | "paid" | "error">("working");
  const [purpose, setPurpose] = useState<"Booking" | "Match">("Booking");

  useEffect(() => {
    if (!sessionId) { setState("error"); return; }
    apiFetch("/payments/cancel", { method: "POST", body: JSON.stringify({ sessionId }) })
      .then((r) => r.json())
      .then((data) => {
        if (!data.payment) return setState("error");
        // Already sent to the bank: the result page shows "processing" until it is settled
        if (data.payment.status === "Pending" || data.payment.status === "RefundDue") {
          return navigate(`/user/payment/success?session_id=${encodeURIComponent(sessionId)}`, { replace: true });
        }
        setPurpose(data.payment.purpose);
        setState(data.payment.status === "Paid" ? "paid" : "cancelled");
      })
      .catch(() => setState("error"));
  }, [sessionId, navigate]);

  if (state === "working") {
    return <Spinner label={t("Cancelling your checkout...")} />;
  }

  if (state === "paid") {
    return (
      <div className="max-w-2xl mx-auto text-center py-16 space-y-4">
        <CheckCircle size={48} className="mx-auto text-brand-primary" />
        <h2 className="font-display text-3xl md:text-4xl font-bold uppercase italic tracking-tight text-brand-dark">{t("This payment was already completed")}</h2>
        <p className="text-slate-600">{t("Your booking is confirmed.")}</p>
        <Link to="/user/my-bookings" className={btn.primary}>{t("View My Bookings")}</Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto text-center py-16 space-y-4">
      <XCircle size={48} className="mx-auto text-slate-400" />
      <h2 className="font-display text-3xl md:text-4xl font-bold uppercase italic tracking-tight text-brand-dark">{t("Payment cancelled")}</h2>
      <p className="text-slate-600">
        {state === "error"
          ? t("We couldn't find this checkout. If you were charged, your booking will appear in My Bookings.")
          : t(purpose === "Match" ? "You were not charged. The court has been released and the match was not created." : "You were not charged. The court has been released.")}
      </p>
      <div className="flex justify-center gap-3">
        <Link to={purpose === "Match" ? "/user/matches/create" : "/user/booking"} className={`${btn.primary} px-6 py-3`}>{t("Try Again")}</Link>
        <Link to="/user/dashboard" className={`${btn.ghost} px-6 py-3`}>{t("Dashboard")}</Link>
      </div>
    </div>
  );
}
