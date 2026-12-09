import { apiFetch } from "../../api";
import { useState } from "react";
import { Link, useLocation } from "react-router";
import { CreditCard, Lock, QrCode } from "lucide-react";
import DuitNowCheckout, { type DuitNowPayment } from "../../components/DuitNowCheckout";
import { rm } from "../../time";
import { useConfirm } from "../../components/ConfirmDialog";

type PaymentCourt = { facilityID: number; facilityName: string; rate: number; subtotal: number };

export default function Payment() {
  const location = useLocation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [method, setMethod] = useState<"card" | "duitnow">("card"); // card = Stripe, duitnow = DuitNow QR
  const [qr, setQr] = useState<DuitNowPayment | null>(null);       // DuitNow QR shown on this page once created
  const [confirm, confirmDialog] = useConfirm();

  // Passed from the Book a Facility page
  const booking = location.state as {
    sport: string; date: string; startHour: number; duration: number;
    time: string; endTime: string; courts: PaymentCourt[]; total: string;
  } | null;

  if (!booking?.courts?.length) {
    return (
      <div className="max-w-3xl mx-auto p-8 pt-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-800">No booking selected</h1>
        <p className="text-slate-500">Choose your courts first, then continue to payment.</p>
        <Link to="/user/booking" className="inline-block bg-brand-primary text-white px-6 py-3 rounded-xl font-bold">Book a Facility</Link>
      </div>
    );
  }

  const courtNames = booking.courts.map((c) => c.facilityName).join(", ");

  const handlePayment = async () => {
    setError("");

    // Double confirmation before charging
    const ok = await confirm([
      {
        title: "Confirm your booking details",
        message: (
          <>
            <p><strong>{booking.sport}</strong>: {courtNames}</p>
            <p>{booking.date}, {booking.time} – {booking.endTime} ({booking.duration} Hour{booking.duration > 1 ? "s" : ""})</p>
          </>
        ),
        confirmText: "Details are correct",
      },
      {
        title: `Pay RM ${booking.total} now?`,
        message: (
          <>
            {method === "card"
              ? <p>You'll be taken to our secure payment page (Stripe). Your court{booking.courts.length > 1 ? "s are" : " is"} held for 30 minutes while you pay.</p>
              : <p>A DuitNow QR will appear on this page. Scan it with your banking app or e-wallet. Your court{booking.courts.length > 1 ? "s are" : " is"} held for 15 minutes while you pay.</p>}
            <p className="font-medium text-slate-700">Bookings are non-refundable once paid.</p>
          </>
        ),
        confirmText: `Pay RM ${booking.total}`,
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

      if (data.success && data.gateway === "DuitNow" && data.payment) {
        setQr(data.payment); // show the QR right here on the checkout page
        setLoading(false);
        return;
      }
      if (data.success && data.checkoutUrl) {
        window.location.href = data.checkoutUrl; // Stripe Checkout
        return;
      }
      setError(data.message || "Could not start the payment.");
    } catch {
      setError("Could not start the payment. Please check your connection.");
    }
    setLoading(false);
  };

  if (qr) {
    return (
      <div className="max-w-3xl mx-auto p-8 pt-20 space-y-6">
        <h1 className="font-display text-4xl font-bold uppercase italic tracking-tight text-brand-dark">Payment</h1>
        <DuitNowCheckout txnID={qr.txnID} initial={qr} />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto p-8 pt-20">
      <h1 className="font-display text-4xl font-bold uppercase italic tracking-tight text-brand-dark mb-2">Payment</h1>
      <p className="text-slate-500 mb-8">
        {booking.sport} on <span className="font-semibold">{booking.date}</span>,{" "}
        <span className="font-semibold">{booking.time} – {booking.endTime}</span> ({booking.duration} Hour{booking.duration > 1 ? "s" : ""})
      </p>

      <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-xl space-y-6">
        <div className="space-y-2">
          {booking.courts.map((c) => (
            <div key={c.facilityID} className="flex justify-between text-sm">
              <span className="text-slate-700">{c.facilityName}</span>
              <span className="text-slate-600">RM {rm(c.rate)} × {booking.duration}h = <span className="font-semibold text-slate-800">RM {rm(c.subtotal)}</span></span>
            </div>
          ))}
        </div>

        <div className="border-t border-slate-100 pt-4">
          <div className="text-sm text-slate-500 uppercase tracking-widest">Amount Due</div>
          <div className="text-5xl font-bold text-brand-primary">RM {booking.total}</div>
        </div>

        {/* Payment method: two independent gateways */}
        <div>
          <div className="text-sm text-slate-500 uppercase tracking-widest mb-2">Payment method</div>
          <div className="grid sm:grid-cols-2 gap-3">
            {([
              { key: "card", icon: CreditCard, title: "Card", hint: "Visa / Mastercard via Stripe" },
              { key: "duitnow", icon: QrCode, title: "DuitNow QR", hint: "Scan with your bank app or e-wallet" },
            ] as const).map((m) => (
              <button key={m.key} type="button" onClick={() => setMethod(m.key)}
                className={`flex items-center gap-3 p-4 rounded-2xl border-2 text-left transition-all ${method === m.key ? "border-brand-primary bg-brand-primary/5" : "border-slate-200 hover:border-slate-300"}`}>
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${method === m.key ? "bg-brand-primary text-white" : "bg-slate-100 text-slate-500"}`}><m.icon size={20} /></div>
                <div>
                  <p className="font-bold text-slate-800">{m.title}</p>
                  <p className="text-xs text-slate-500">{m.hint}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {error && <div className="text-red-500 text-sm font-medium">{error}</div>}

        <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 text-slate-600 text-sm flex items-start gap-2">
          <Lock size={16} className="shrink-0 mt-0.5" />
          <span>{method === "card"
            ? "Payments are processed securely by Stripe. Your card details never reach FINZ Sports."
            : "DuitNow QR payments are confirmed automatically by the payment provider."} Bookings are non-refundable.</span>
        </div>

        <button
          onClick={handlePayment}
          disabled={loading}
          className="w-full bg-brand-primary hover:bg-brand-red-dark disabled:opacity-60 text-white py-4 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
        >
          {method === "card" ? <CreditCard size={20} /> : <QrCode size={20} />}{" "}
          {loading ? (method === "card" ? "Redirecting to secure payment..." : "Generating your QR...") : method === "card" ? `Pay RM ${booking.total} by Card` : `Get DuitNow QR for RM ${booking.total}`}
        </button>
      </div>
      {confirmDialog}
    </div>
  );
}
