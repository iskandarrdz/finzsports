import { useNavigate } from "react-router";
import { Calendar, Clock, MapPin, CreditCard, AlertCircle } from "lucide-react";
import { t } from "../../i18n";

export default function BookingConfirm() {
  const navigate = useNavigate();

  return (
    <div className="fixed inset-0 !m-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="bg-brand-primary p-6 text-white text-center">
          <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4 backdrop-blur-md">
            <Calendar size={32} />
          </div>
          <h2 className="text-2xl font-bold">{t("Booking Confirmation")}</h2>
          <p className="text-brand-cream/80 mt-1">{t("Please review details before payment")}</p>
        </div>

        <div className="p-6">
          <div className="space-y-4 mb-6 bg-brand-cream p-4 rounded-2xl border border-brand-primary/20">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-brand-primary shadow-sm border border-brand-primary/10">
                <MapPin size={18} />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium">{t("Facility")}</p>
                <p className="font-semibold text-slate-800">Futsal Court A</p>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-brand-primary shadow-sm border border-brand-primary/10">
                <Calendar size={18} />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium">{t("Date")}</p>
                <p className="font-semibold text-slate-800">October 15, 2024</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-brand-primary shadow-sm border border-brand-primary/10">
                <Clock size={18} />
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium">{t("Time")}</p>
                <p className="font-semibold text-slate-800">20:00 - 22:00 (2 Hours)</p>
              </div>
            </div>
          </div>

          <div className="flex justify-between items-center mb-8 px-2">
            <span className="text-slate-600 font-medium">{t("Total Cost")}</span>
            <span className="text-3xl font-bold text-slate-900">RM 80.00</span>
          </div>

          <div className="flex gap-3">
            <button 
              onClick={() => navigate(-1)}
              className="flex-1 py-3 px-4 border border-slate-300 rounded-xl font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {t("Edit")}
            </button>
            <button 
              onClick={() => navigate("/user/payment")}
              className="flex-1 py-3 px-4 bg-brand-primary hover:bg-brand-red-dark text-white rounded-xl font-bold shadow-md flex items-center justify-center gap-2 transition-all"
            >
              {t("Proceed to Pay")} <CreditCard size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}