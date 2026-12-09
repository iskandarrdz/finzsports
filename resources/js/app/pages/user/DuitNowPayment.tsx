import { Link, useLocation, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import DuitNowCheckout, { type DuitNowPayment as DuitNowPaymentData } from "../../components/DuitNowCheckout";
import { PageHeader } from "../../components/brand";

/** /user/payment/duitnow/:txn: QR checkout that survives a page refresh (also used after hosting a match). */
export default function DuitNowPayment() {
  const { txn = "" } = useParams();
  const initial = (useLocation().state as { payment?: DuitNowPaymentData } | null)?.payment;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <PageHeader eyebrow="Checkout" title="Pay with DuitNow QR" subtitle="Scan, pay, and this page confirms automatically."
        actions={<Link to="/user/my-bookings" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-brand-dark"><ArrowLeft size={15} /> My Bookings</Link>} />
      <DuitNowCheckout txnID={txn} initial={initial} />
    </div>
  );
}
