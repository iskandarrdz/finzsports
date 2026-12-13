import { apiFetch } from "../../api";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { MapPin, Info, Check, X, Users, ArrowRight, CalendarCheck } from "lucide-react";
import { KindTag } from "../../components/brand";
import { t, tn, tr } from "../../i18n";
import {
  minBookingDate, hourLabel, isPastSlot, startHourOptions, firstAvailableHour,
  durationOptions, endTimeLabel, maxDurationFrom, rm,
} from "../../time";

type Court = {
  facilityID: number;
  facilityName: string;
  facilityType: string;
  location: string | null;
  status: "Available" | "Booked" | "Maintenance" | "Closed";
  rate: number | null;      // RM per hour at the chosen start time
  subtotal: number | null;  // rate x duration
};

const SPORTS = ["Badminton", "Futsal", "Pickleball"];

export default function FacilityBooking() {
  const navigate = useNavigate();

  const [sport, setSport] = useState("Badminton");
  const [date, setDate] = useState("");
  const [hour, setHour] = useState(20);        // start hour, 8..25 (24 = 00:00 next day)
  const [duration, setDuration] = useState(1); // 1-6 hours

  const [courts, setCourts] = useState<Court[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [infoCourt, setInfoCourt] = useState<Court | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);

  const startTime = hourLabel(hour);
  const endTime = endTimeLabel(hour, duration); // auto-calculated

  const selectedCourts = courts.filter((c) => selectedIds.includes(c.facilityID));
  const totalPerHour = selectedCourts.reduce((sum, c) => sum + (c.rate ?? 0), 0);
  const total = totalPerHour * duration;

  // Any change to sport/date/time/duration changes prices & availability, so clear the results
  const resetResults = () => { setCourts([]); setSelectedIds([]); setChecked(false); };

  const changeSport = (value: string) => { setSport(value); resetResults(); };

  const changeHour = (value: number) => {
    setHour(value);
    setDuration((d) => Math.min(d, maxDurationFrom(value)));
    resetResults();
  };

  const changeDate = (value: string) => {
    setDate(value);
    resetResults();
    if (isPastSlot(value, hour)) {
      const next = firstAvailableHour(value);
      if (next !== null) changeHour(next);
    }
  };

  const changeDuration = (value: number) => { setDuration(value); resetResults(); };

  const checkAvailability = async () => {
    setFormError("");
    if (!date) return setFormError(t("Please choose a date."));
    if (date < minBookingDate()) return setFormError(t("You can't book a date that has already passed."));
    if (isPastSlot(date, hour)) return setFormError(t("That start time has already passed. Please choose a later time."));

    setLoading(true);
    resetResults();
    try {
      const res = await apiFetch(`/availability?sport=${sport}&date=${date}&startHour=${hour}&duration=${duration}`);
      const data = await res.json();
      if (data.success) {
        setCourts(data.facilities);
        setChecked(true);
      } else {
        setFormError(data.message || t("Could not check availability."));
      }
    } catch {
      setFormError(t("Failed to connect to the server."));
    } finally {
      setLoading(false);
    }
  };

  const toggleCourt = (c: Court) => {
    if (c.status !== "Available") return setInfoCourt(c);
    setSelectedIds((ids) => ids.includes(c.facilityID) ? ids.filter((id) => id !== c.facilityID) : [...ids, c.facilityID]);
  };

  const availableIds = courts.filter((c) => c.status === "Available").map((c) => c.facilityID);
  const allSelected = availableIds.length > 0 && availableIds.every((id) => selectedIds.includes(id));

  const proceedToPayment = () => {
    setShowConfirm(false);
    navigate("/user/payment", {
      state: {
        sport,
        date,
        startHour: hour,
        duration,
        time: startTime,
        endTime,
        courts: selectedCourts.map((c) => ({
          facilityID: c.facilityID,
          facilityName: c.facilityName,
          rate: c.rate,
          subtotal: (c.rate ?? 0) * duration,
        })),
        total: rm(total),
      },
    });
  };

  return (
    <div className="relative w-full space-y-6 pb-32">
      {/* Header: court bookings are red, social matches are blue */}
      <section className="relative overflow-hidden rounded-3xl bg-speed text-white p-6 md:p-8">
        <div className="relative z-10 max-w-xl">
          <KindTag kind="court" solid />
          <h2 className="font-display text-4xl md:text-5xl font-bold uppercase italic tracking-tight mt-3 leading-none">{t("Book a Court")}</h2>
          <p className="text-white/75 mt-2">{t("Reserve one or more courts for yourself and your friends. Pay once, play right away.")}</p>
          <Link to="/user/matches" className="inline-flex items-center gap-2 mt-5 px-4 py-2.5 rounded-xl border border-white/25 text-white/85 hover:bg-white/10 text-sm font-semibold">
            <Users size={15} /> {t("Looking for players? Join a social match")} <ArrowRight size={15} />
          </Link>
        </div>
        <CalendarCheck size={200} className="absolute right-40 -bottom-12 text-white/[0.05] pointer-events-none hidden md:block" />
      </section>

      {/* Input Section */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80 border-t-4 border-t-brand-primary space-y-6">
        <div className="flex flex-wrap gap-3">
          {SPORTS.map((s) => (
            <button key={s} onClick={() => changeSport(s)}
              className={`px-6 py-2 rounded-lg font-semibold border transition-colors ${sport === s ? "bg-brand-primary border-brand-primary text-white" : "bg-white border-slate-200 text-slate-600 hover:border-brand-primary/50"}`}>
              {t(s)}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4 items-end">
          <label className="flex flex-col gap-1 text-sm text-slate-500">
            {t("Date")}
            <input type="date" min={minBookingDate()} value={date} onChange={(e) => changeDate(e.target.value)} className="p-3 border rounded-lg text-slate-800" />
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-500">
            {t("Start Time")}
            <select value={hour} onChange={(e) => changeHour(Number(e.target.value))} className="p-3 border rounded-lg w-full bg-white text-slate-800">
              {startHourOptions(date).map((o) => (
                <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-500">
            {t("Duration")}
            <select value={duration} onChange={(e) => changeDuration(Number(e.target.value))} className="p-3 border rounded-lg bg-white text-slate-800">
              {durationOptions(hour).map((o) => (
                <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-500">
            {t("End Time")}
            <div className="p-3 border rounded-lg bg-slate-50 font-semibold text-slate-800">{endTime}</div>
          </label>
          <button onClick={checkAvailability} disabled={loading} className="bg-brand-primary hover:bg-brand-red-dark text-white py-3 rounded-lg font-bold uppercase tracking-wide transition-colors">
            {loading ? t("Checking...") : t("Check Availability")}
          </button>
        </div>
        <p className="text-xs text-slate-400">{t("Open daily 08:00 – 02:00. Times marked (+1) are after midnight.")}</p>
        {formError && <p className="text-sm text-red-600">{formError}</p>}
      </div>

      {/* Court Grid */}
      {checked && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-slate-600 text-sm">
              {tr("{sport} courts on {date}, {start} – {end}.", { sport: t(sport), date: <span className="font-semibold">{date}</span>, start: startTime, end: endTime })}{" "}
              {t("Tap courts to select one or more.")}
            </p>
            {availableIds.length > 0 && (
              <button
                onClick={() => setSelectedIds(allSelected ? [] : availableIds)}
                className="text-sm font-semibold text-brand-primary hover:underline">
                {allSelected ? t("Clear selection") : t("Select all available ({n})", { n: availableIds.length })}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {courts.map((c) => {
              const isAvailable = c.status === "Available";
              const isSelected = selectedIds.includes(c.facilityID);
              return (
                <div key={c.facilityID} onClick={() => toggleCourt(c)}
                  className={`relative p-4 rounded-xl border-2 transition-all cursor-pointer select-none ${
                    !isAvailable ? "bg-slate-50 border-slate-200 opacity-60"
                    : isSelected ? "border-brand-primary bg-brand-primary/5" : "bg-white border-slate-200 hover:border-brand-primary/50"
                  }`}>
                  <div className="flex justify-between items-start mb-2">
                    <span className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                      isSelected ? "bg-brand-primary border-brand-primary text-white" : "border-slate-300 bg-white"
                    }`}>
                      {isSelected && <Check size={14} />}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      isAvailable ? "bg-brand-dark text-white" : "bg-slate-200 text-slate-600"
                    }`}>{t(c.status)}</span>
                  </div>
                  <h4 className={`font-bold ${!isAvailable ? "text-slate-400" : "text-slate-800"}`}>{c.facilityName}</h4>
                  <p className="text-[10px] text-slate-400 mt-1 uppercase">{c.location}</p>
                  {isAvailable && c.rate !== null ? (
                    <div className="mt-4">
                      <p className="text-slate-500 text-xs">RM {rm(c.rate)}/{t("hr")} × {duration}{t("h")}</p>
                      <p className="text-brand-primary font-bold">RM {rm(c.rate * duration)}</p>
                    </div>
                  ) : (
                    <p className="text-slate-400 font-bold mt-4 text-sm">---</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Unavailable court info */}
      {infoCourt && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white p-8 rounded-2xl max-w-sm w-full text-center shadow-2xl">
            <Info size={48} className="mx-auto text-brand-primary mb-4" />
            <h3 className="font-bold text-xl mb-2">{infoCourt.facilityName}</h3>
            <p className="text-slate-600 mb-6">
              {infoCourt.status === "Booked"
                ? t("This court is already booked between {start} and {end}.", { start: startTime, end: endTime })
                : t("This court is currently {status}.", { status: t(infoCourt.status).toLowerCase() })}
            </p>
            <button onClick={() => setInfoCourt(null)} className="w-full bg-brand-primary text-white py-3 rounded-xl font-bold">{t("Understood")}</button>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {showConfirm && selectedCourts.length > 0 && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="bg-brand-primary p-6 text-white text-center relative">
              <button onClick={() => setShowConfirm(false)} className="absolute right-4 top-4 text-white/80 hover:text-white"><X size={20} /></button>
              <h3 className="font-display text-3xl font-bold uppercase italic">{t("Court Booking")}</h3>
              <p className="text-white/80">{t("Please review details before payment")}</p>
            </div>

            <div className="p-6 bg-slate-50 space-y-3 overflow-y-auto">
              <div className="flex justify-between"><p className="text-slate-500">{t("Sport")}</p><p className="font-bold text-slate-800">{t(sport)}</p></div>
              <div className="flex justify-between"><p className="text-slate-500">{t("Date")}</p><p className="font-bold text-slate-800">{date}</p></div>
              <div className="flex justify-between"><p className="text-slate-500">{t("Time")}</p><p className="font-bold text-slate-800">{startTime} – {endTime} ({tn(duration, "{n} Hour", "{n} Hours")})</p></div>

              <div className="pt-3 border-t border-slate-200 space-y-2">
                <p className="text-slate-500 text-sm">{t("Courts ({n})", { n: selectedCourts.length })}</p>
                {selectedCourts.map((c) => (
                  <div key={c.facilityID} className="flex justify-between text-sm">
                    <span className="text-slate-700">{c.facilityName}</span>
                    <span className="text-slate-600">RM {rm(c.rate ?? 0)} × {duration}{t("h")} = <span className="font-semibold text-slate-800">RM {rm((c.rate ?? 0) * duration)}</span></span>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-between items-center">
                <p className="font-bold text-slate-800">{t("Total Cost")}</p>
                <p className="font-display text-4xl font-bold text-brand-primary">RM {rm(total)}</p>
              </div>
            </div>

            <div className="p-6 flex gap-4">
              <button onClick={() => setShowConfirm(false)} className="w-1/2 border border-slate-300 py-3.5 rounded-xl font-bold text-slate-700 hover:bg-slate-50">
                {t("Edit")}
              </button>
              <button onClick={proceedToPayment} className="w-1/2 bg-brand-primary text-white py-3.5 rounded-xl font-bold hover:bg-brand-red-dark transition-all">
                {t("Proceed to Pay")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Bottom Bar */}
      <div className="sticky bottom-6 z-40 bg-brand-dark p-4 shadow-2xl rounded-2xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 text-white">
          <div className="p-3 bg-white/10 rounded-xl"><MapPin size={24} className="text-brand-primary" /></div>
          <div>
            <p className="text-white/60 text-xs font-bold uppercase tracking-wider">
              {selectedCourts.length === 0 ? t("Selected") : `${tn(selectedCourts.length, "{n} court", "{n} courts")} × ${duration}${t("h")}`}
            </p>
            <p className="font-bold text-lg">
              {selectedCourts.length === 0
                ? t("None Selected")
                : selectedCourts.length <= 2
                  ? selectedCourts.map((c) => c.facilityName).join(", ")
                  : t("{name} +{n} more", { name: selectedCourts[0].facilityName, n: selectedCourts.length - 1 })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {selectedCourts.length > 0 && (
            <div className="text-right text-white">
              <p className="text-xs text-white/70">RM {rm(totalPerHour)}/{t("hr")} × {duration}{t("h")}</p>
              <p className="font-display text-3xl font-bold">RM {rm(total)}</p>
            </div>
          )}
          <button onClick={() => setShowConfirm(true)} disabled={selectedCourts.length === 0}
            className="bg-brand-primary hover:bg-brand-red-dark text-white px-8 py-3 rounded-xl font-display text-lg font-bold uppercase italic tracking-wide shadow-lg shadow-brand-primary/40 disabled:opacity-50 transition-colors">
            {t("Book Now")}
          </button>
        </div>
      </div>
    </div>
  );
}
