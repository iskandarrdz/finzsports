import { apiFetch } from "../../api";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { XCircle, CheckCircle } from "lucide-react";
import { t } from "../../i18n";

/** Stripe sends members here when they leave checkout without paying: /user/payment/cancelled?session_id=cs_... */
export default function PaymentCancelled() {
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
        setPurpose(data.payment.purpose);
        setState(data.payment.status === "Paid" ? "paid" : "cancelled");
      })
      .catch(() => setState("error"));
  }, [sessionId]);

  if (state === "working") {
    return <div className="max-w-2xl mx-auto text-center py-24 text-slate-500">{t("Cancelling your checkout...")}</div>;
  }

  if (state === "paid") {
    return (
      <div className="max-w-2xl mx-auto text-center py-16 space-y-4">
        <CheckCircle size={48} className="mx-auto text-brand-primary" />
        <h2 className="font-display text-3xl md:text-4xl font-bold uppercase italic tracking-tight text-brand-dark">{t("This payment was already completed")}</h2>
        <p className="text-slate-600">{t("Your booking is confirmed.")}</p>
        <Link to="/user/my-bookings" className="inline-block px-6 py-3 bg-brand-primary text-white rounded-xl font-bold">{t("View My Bookings")}</Link>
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
        <Link to={purpose === "Match" ? "/user/matches/create" : "/user/booking"} className="px-6 py-3 bg-brand-primary text-white rounded-xl font-bold">{t("Try Again")}</Link>
        <Link to="/user/dashboard" className="px-6 py-3 border border-slate-300 text-slate-700 rounded-xl font-medium">{t("Dashboard")}</Link>
      </div>
    </div>
  );
}
