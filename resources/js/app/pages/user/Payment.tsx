import { apiFetch } from "../../api";
import { useState } from "react";
import { Link, useLocation } from "react-router";
import { CreditCard, Landmark, Lock } from "lucide-react";
import { rm } from "../../time";
import { useConfirm } from "../../components/ConfirmDialog";
import { t, tn } from "../../i18n";
import { PageHeader, Notice, btn } from "../../components/brand";
import { pauseForPayment } from "../../session";

type PaymentCourt = { facilityID: number; facilityName: string; rate: number; subtotal: number };

export default function Payment() {
  const location = useLocation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [method, setMethod] = useState<"card" | "fpx">("card"); // both are paid on Stripe's page
  const [confirm, confirmDialog] = useConfirm();

  // Passed from the Book a Facility page
  const booking = location.state as {
    sport: string; date: string; startHour: number; duration: number;
    time: string; endTime: string; courts: PaymentCourt[]; total: string;
  } | null;

  if (!booking?.courts?.length) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center space-y-5">
        <h1 className="font-display text-4xl font-bold uppercase italic text-brand-dark">{t("No booking selected")}</h1>
        <Link to="/user/booking" className={btn.primary}>{t("Book a Facility")}</Link>
      </div>
    );
  }

  const courtNames = booking.courts.map((c) => c.facilityName).join(", ");

  const handlePayment = async () => {
    setError("");

    // Double confirmation before charging
    const ok = await confirm([
      {
        title: t("Confirm your booking details"),
        message: (
          <>
            <p><strong>{t(booking.sport)}</strong>: {courtNames}</p>
            <p>{booking.date}, {booking.time} – {booking.endTime} ({tn(booking.duration, "{n} Hour", "{n} Hours")})</p>
          </>
        ),
        confirmText: t("Details are correct"),
      },
      {
        title: t("Pay RM {amount} now?", { amount: booking.total }),
        message: (
          <>
            {method === "card"
              ? <p>{tn(booking.courts.length, "You'll be taken to our secure payment page (Stripe). Your court is held for 30 minutes while you pay.", "You'll be taken to our secure payment page (Stripe). Your courts are held for 30 minutes while you pay.")}</p>
              : <p>{tn(booking.courts.length, "You'll choose your bank on our secure payment page (Stripe), then approve the payment in your online banking. Your court is held for 30 minutes while you pay.", "You'll choose your bank on our secure payment page (Stripe), then approve the payment in your online banking. Your courts are held for 30 minutes while you pay.")}</p>}
            <p className="font-medium text-slate-700">{t("Bookings are non-refundable once paid.")}</p>
          </>
        ),
        confirmText: t("Pay RM {amount}", { amount: booking.total }),
        tone: "payment",
      },
    ]);
    if (!ok) return;

    setLoading(true);
    try {
      const response = await apiFetch("/bookings", {
        method: "POST",
        body: JSON.stringify({
          facilityIDs: booking.courts.map((c) => c.facilityID),
          date: booking.date,
          startHour: booking.startHour,
          duration: booking.duration,
          paymentMethod: method,
        }),
      });
      const data = await response.json();

      if (data.success && data.checkoutUrl) {
        pauseForPayment();
        window.location.href = data.checkoutUrl; // Stripe Checkout
        return;
      }
      setError(data.message || t("Could not start the payment."));
    } catch {
      setError(t("Could not start the payment. Please check your connection."));
    }
    setLoading(false);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <PageHeader title={t("Payment")} subtitle={<>
        {t("{sport} on", { sport: t(booking.sport) })} <span className="font-semibold">{booking.date}</span>,{" "}
        <span className="font-semibold">{booking.time} – {booking.endTime}</span> ({tn(booking.duration, "{n} Hour", "{n} Hours")})</>} />

      <div className="surface-3d bg-white p-6 md:p-8 rounded-3xl space-y-6">
        <div className="space-y-2">
          {booking.courts.map((c) => (
            <div key={c.facilityID} className="flex justify-between text-sm">
              <span className="text-slate-700">{c.facilityName}</span>
              <span className="text-slate-600">RM {rm(c.rate)} × {booking.duration}{t("h")} = <span className="font-semibold text-slate-800">RM {rm(c.subtotal)}</span></span>
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-carbon hero-3d text-white p-5 flex items-end justify-between gap-4">
          <div className="text-xs font-bold text-white/60 uppercase tracking-widest">{t("Amount Due")}</div>
          <div className="font-display text-5xl md:text-6xl font-bold leading-none num-3d-light">RM {booking.total}</div>
        </div>

        {/* Payment method */}
        <div>
          <div className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">{t("Payment method")}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {([
              { key: "card", icon: CreditCard, title: "Card", hint: "Visa / Mastercard via Stripe" },
              { key: "fpx", icon: Landmark, title: "Online Banking (FPX)", hint: "Pay from your Malaysian bank account" },
            ] as const).map((m) => (
              <button key={m.key} type="button" onClick={() => setMethod(m.key)}
                className={`flex items-center gap-3 p-4 rounded-2xl border-2 text-left transition-all ${method === m.key ? "border-brand-primary bg-brand-primary/5 shadow-[0_0_0_4px_rgba(220,31,38,.12)]" : "raised-3d bg-white border-transparent hover:border-slate-300"}`}>
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${method === m.key ? "chip-3d bg-brand-primary text-white" : "bg-slate-100 inset-3d text-slate-500"}`}><m.icon size={20} /></div>
                <div>
                  <p className="font-bold text-slate-800">{t(m.title)}</p>
                  <p className="text-xs text-slate-500">{t(m.hint)}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        <div className="bg-slate-100 inset-3d p-4 rounded-xl text-slate-600 text-sm flex items-start gap-2">
          <Lock size={16} className="shrink-0 mt-0.5" />
          <span>{method === "card"
            ? t("Payments are processed securely by Stripe. Your card details never reach FINZ Sports.")
            : t("Payments are processed securely by Stripe. Your banking login never reaches FINZ Sports.")} {t("Bookings are non-refundable.")}</span>
        </div>

        <button
          onClick={handlePayment}
          disabled={loading}
          className={`${btn.primary} w-full py-4 font-display text-xl font-bold uppercase italic tracking-wide`}
        >
          {method === "card" ? <CreditCard size={20} /> : <Landmark size={20} />}{" "}
          {loading ? t("Redirecting to secure payment...") : t(method === "card" ? "Pay RM {amount} by Card" : "Pay RM {amount} by FPX", { amount: booking.total })}
        </button>
      </div>
      {confirmDialog}
    </div>
  );
}
