import { apiFetch } from "../../api";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Users, Trophy, MapPin, Calendar, Clock, AlignLeft, Timer, Type, Gauge, Info, Crown, CreditCard, QrCode } from "lucide-react";
import {
  minBookingDate, hourLabel, isPastSlot, startHourOptions, firstAvailableHour,
  durationOptions, endTimeLabel, maxDurationFrom, rm,
} from "../../time";
import { useConfirm } from "../../components/ConfirmDialog";
import { KindTag, Notice, sportIcon, inputMatchCls } from "../../components/brand";
import { t, tn, tr } from "../../i18n";

type Court = {
  facilityID: number;
  facilityName: string;
  status: "Available" | "Booked" | "Maintenance" | "Closed";
  rate: number | null;
  subtotal: number | null;
};

const SPORTS = ["Futsal", "Badminton", "Pickleball"];
const DEFAULT_PLAYERS: Record<string, number> = { Futsal: 10, Badminton: 4, Pickleball: 4 };
const TITLE_MAX = 60;
const TITLE_IDEAS: Record<string, string[]> = {
  Futsal: ["Friday Night Futsal", "Weekend Kickabout", "5-a-side Showdown"],
  Badminton: ["Morning Smash Session", "Doubles Night", "Shuttle Social"],
  Pickleball: ["Pickleball Social", "Dink & Drive", "Beginners Rally"],
};

export default function CreateMatch() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    title: "",
    sport: "Futsal",
    facilityID: 0,
    date: "",
    hour: 20,      // start hour 8..25 (24 = 00:00 next day)
    duration: 1,   // 1-6 hours
    level: "Intermediate",
    players: DEFAULT_PLAYERS.Futsal,
    description: "",
  });

  const [courts, setCourts] = useState<Court[]>([]);
  const [courtsLoading, setCourtsLoading] = useState(false);
  const [courtsError, setCourtsError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [method, setMethod] = useState<"card" | "duitnow">("card"); // card = Stripe, duitnow = DuitNow QR
  const [confirm, confirmDialog] = useConfirm();

  const startTime = hourLabel(form.hour);
  const endTime = endTimeLabel(form.hour, form.duration);
  const slotReady = !!form.date && form.date >= minBookingDate() && !isPastSlot(form.date, form.hour);
  const title = form.title.trim();

  // Load courts (availability + price) for the chosen sport and slot
  useEffect(() => {
    if (!slotReady) { setCourts([]); return; }
    let ignore = false;
    setCourtsLoading(true);
    setCourtsError("");
    apiFetch(`/availability?sport=${form.sport}&date=${form.date}&startHour=${form.hour}&duration=${form.duration}`)
      .then((res) => res.json())
      .then((data) => {
        if (ignore) return;
        if (data.success) setCourts(data.facilities);
        else { setCourts([]); setCourtsError(data.message || t("Could not load courts.")); }
      })
      .catch(() => !ignore && setCourtsError(t("Failed to load courts from the server.")))
      .finally(() => !ignore && setCourtsLoading(false));
    return () => { ignore = true; };
  }, [form.sport, form.date, form.hour, form.duration, slotReady]);

  // Keep the selected court valid: default to the first available one
  useEffect(() => {
    const current = courts.find((c) => c.facilityID === form.facilityID);
    if (!current || current.status !== "Available") {
      const first = courts.find((c) => c.status === "Available");
      setForm((f) => ({ ...f, facilityID: first?.facilityID ?? 0 }));
    }
  }, [courts]);

  const court = courts.find((c) => c.facilityID === form.facilityID && c.status === "Available");
  const MAX_PLAYERS = 100; // sanity cap only; no per-court limit
  const players = Math.min(Math.max(form.players || 2, 2), MAX_PLAYERS);
  const courtTotal = court?.subtotal ?? null;
  const SportIcon = sportIcon(form.sport);

  const changeSport = (sport: string) =>
    setForm({ ...form, sport, facilityID: 0, players: DEFAULT_PLAYERS[sport] });

  const changeDate = (date: string) => {
    let hour = form.hour;
    if (isPastSlot(date, hour)) hour = firstAvailableHour(date) ?? hour;
    setForm({ ...form, date, hour, duration: Math.min(form.duration, maxDurationFrom(hour)) });
  };

  const changeHour = (hour: number) =>
    setForm({ ...form, hour, duration: Math.min(form.duration, maxDurationFrom(hour)) });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (title.length < 3) return setError(t("Give your match a name (at least 3 characters)."));
    if (!form.date || form.date < minBookingDate()) return setError(t("Please choose a date that hasn't passed."));
    if (isPastSlot(form.date, form.hour)) return setError(t("That start time has already passed. Please choose a later time."));
    if (!court) return setError(t("Please choose an available court."));

    // Double confirmation: match details, then payment
    const ok = await confirm([
      {
        title: t("Create this match?"),
        message: (
          <>
            <p className="font-display text-xl font-bold uppercase italic text-match">{title}</p>
            <p>{tr("{sport} at {court}", { sport: <strong>{t(form.sport)}</strong>, court: court.facilityName })}</p>
            <p>{form.date}, {startTime} – {endTime} ({tn(form.duration, "{n} Hour", "{n} Hours")})</p>
            <p>{t(form.level)} · {t("{n} players (including you)", { n: players })}</p>
          </>
        ),
        confirmText: t("Details are correct"),
      },
      {
        title: t("Pay RM {amount} for the court?", { amount: rm(courtTotal ?? 0) }),
        message: (
          <>
            {method === "card"
              ? <p>{t("You'll be taken to our secure payment page (Stripe). The court is held for 30 minutes while you pay.")}</p>
              : <p>{t("A DuitNow QR will appear next. Scan it with your banking app or e-wallet. The court is held for 15 minutes while you pay.")}</p>}
            <p>{t("Your match opens to other players once payment succeeds.")}</p>
            <p className="font-medium text-slate-700">{t("The court booking is non-refundable, even if you cancel the match later.")}</p>
          </>
        ),
        confirmText: t("Pay RM {amount}", { amount: rm(courtTotal ?? 0) }),
        tone: "payment",
      },
    ]);
    if (!ok) return;

    setLoading(true);
    try {
      // Laravel reserves the court, creates the match, and returns a Stripe Checkout link
      const res = await apiFetch("/matches", {
        method: "POST",
        body: JSON.stringify({
          title,
          facilityID: court.facilityID,
          date: form.date,
          startHour: form.hour,
          duration: form.duration,
          skillLevel: form.level,
          requiredPlayers: players,
          description: form.description.trim() || null,
          paymentMethod: method,
        }),
      });
      const data = await res.json();

      if (data.success && data.gateway === "DuitNow" && data.payment) {
        navigate(`/user/payment/duitnow/${encodeURIComponent(data.payment.txnID)}`, { state: { payment: data.payment } });
        return;
      }
      if (data.success && data.checkoutUrl) {
        window.location.href = data.checkoutUrl; // Stripe Checkout
        return;
      }
      const firstError = data.errors ? (Object.values(data.errors)[0] as string[])[0] : null;
      setError(firstError || data.message || t("Failed to create match."));
    } catch {
      setError(t("An error occurred while creating the match."));
    }
    setLoading(false);
  };

  const field = `${inputMatchCls} pl-10 appearance-none`;
  const Label = ({ children }: { children: React.ReactNode }) => (
    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">{children}</label>
  );

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <section className="relative overflow-hidden rounded-3xl bg-speed-match text-white p-6 md:p-8">
        <KindTag kind="match" solid />
        <h2 className="font-display text-4xl md:text-5xl font-bold uppercase italic tracking-tight mt-3 leading-none">{t("Host a Social Match")}</h2>
        <p className="text-white/75 mt-2 max-w-xl">{t("Book a court, give your game a name, and let other residents join you.")}</p>
        <Users size={200} className="absolute -right-6 -bottom-10 text-white/[0.06] pointer-events-none" />
      </section>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Left: Form */}
        <div className="flex-1 bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
          <div className="h-1.5 bg-match" />
          <form onSubmit={handleSubmit} className="p-6 md:p-8 space-y-6">
            {error && <Notice tone="error">{error}</Notice>}

            {/* Match name */}
            <div>
              <Label>{t("Match name")}</Label>
              <div className="relative">
                <input required minLength={3} maxLength={TITLE_MAX} value={form.title} autoFocus
                  placeholder={t("e.g. {example}", { example: t(TITLE_IDEAS[form.sport][0]) })}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className={`${inputMatchCls} pl-10 pr-16 text-base font-semibold`} />
                <Type className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">{form.title.length}/{TITLE_MAX}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                <span className="text-xs text-slate-400">{t("Ideas:")}</span>
                {TITLE_IDEAS[form.sport].map((idea) => t(idea)).map((idea) => (
                  <button type="button" key={idea} onClick={() => setForm({ ...form, title: idea })}
                    className="px-2.5 py-1 rounded-full bg-match-soft text-match text-xs font-semibold hover:bg-match hover:text-white transition-colors">{idea}</button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <Label>{t("Sport")}</Label>
                <div className="relative">
                  <select required className={field} value={form.sport} onChange={(e) => changeSport(e.target.value)}>
                    {SPORTS.map((s) => <option key={s} value={s}>{t(s)}</option>)}
                  </select>
                  <Trophy className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={17} />
                </div>
              </div>

              <div>
                <Label>{t("Date")}</Label>
                <div className="relative">
                  <input type="date" required min={minBookingDate()} value={form.date} className={field} onChange={(e) => changeDate(e.target.value)} />
                  <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={17} />
                </div>
              </div>

              <div>
                <Label>{t("Start time")}</Label>
                <div className="relative">
                  <select required value={form.hour} onChange={(e) => changeHour(Number(e.target.value))} className={field}>
                    {startHourOptions(form.date).map((o) => (
                      <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
                    ))}
                  </select>
                  <Clock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={17} />
                </div>
              </div>

              <div>
                <Label>{t("Duration")}</Label>
                <div className="relative">
                  <select required value={form.duration} onChange={(e) => setForm({ ...form, duration: Number(e.target.value) })} className={field}>
                    {durationOptions(form.hour).map((o) => (
                      <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
                    ))}
                  </select>
                  <Timer className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={17} />
                </div>
              </div>

              <div>
                <Label>{t("End time")}</Label>
                <div className="relative">
                  <div className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm bg-slate-50 font-semibold text-slate-800">{endTime}</div>
                  <Clock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                </div>
              </div>

              <div>
                <Label>{t("Court")}</Label>
                <div className="relative">
                  <select required className={field} value={form.facilityID || ""} disabled={!slotReady || courtsLoading}
                    onChange={(e) => setForm({ ...form, facilityID: Number(e.target.value) })}>
                    {!slotReady ? <option value="">{t("Choose date & time first")}</option>
                      : courtsLoading ? <option value="">{t("Checking courts...")}</option>
                      : !courts.some((c) => c.status === "Available") ? <option value="">{t("No courts free at this time")}</option>
                      : null}
                    {courts.map((c) => (
                      <option key={c.facilityID} value={c.facilityID} disabled={c.status !== "Available"}>
                        {c.facilityName}{c.status === "Available" ? ` — RM ${rm(c.rate ?? 0)}/${t("hr")}` : ` (${t(c.status)})`}
                      </option>
                    ))}
                  </select>
                  <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={17} />
                </div>
                {courtsError && <p className="text-xs text-red-600 mt-1">{courtsError}</p>}
              </div>

              <div>
                <Label>{t("Skill level")}</Label>
                <div className="relative">
                  <select required className={field} value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
                    {["Beginner", "Intermediate", "Advanced", "All Levels"].map((l) => <option key={l} value={l}>{t(l)}</option>)}
                  </select>
                  <Gauge className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={17} />
                </div>
              </div>

              <div>
                <Label>{t("Total players (incl. you)")}</Label>
                <div className="relative">
                  <input type="number" min={2} max={MAX_PLAYERS} required value={form.players} className={`${inputMatchCls} pl-10`}
                    onChange={(e) => setForm({ ...form, players: Number(e.target.value) })}
                    onBlur={() => setForm({ ...form, players })} />
                  <Users className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={17} />
                </div>
                <p className="text-xs text-slate-400 mt-1">{t("At least 2 players.")}</p>
              </div>

              <div className="md:col-span-2">
                <Label>{t("Description (optional)")}</Label>
                <div className="relative">
                  <textarea rows={3} maxLength={500} value={form.description}
                    placeholder={t("e.g. Friendly game, bring a light and a dark shirt.")}
                    className={`${inputMatchCls} pl-10`}
                    onChange={(e) => setForm({ ...form, description: e.target.value })} />
                  <AlignLeft className="absolute left-3.5 top-3 text-slate-400" size={17} />
                </div>
              </div>
            </div>

            {/* Payment method for the court: two independent gateways */}
            <div>
              <Label>{t("Pay for the court with")}</Label>
              <div className="grid sm:grid-cols-2 gap-3">
                {([
                  { key: "card", icon: CreditCard, title: "Card", hint: "Visa / Mastercard via Stripe" },
                  { key: "duitnow", icon: QrCode, title: "DuitNow QR", hint: "Scan with your bank app or e-wallet" },
                ] as const).map((m) => (
                  <button key={m.key} type="button" onClick={() => setMethod(m.key)}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border-2 text-left transition-all ${method === m.key ? "border-match bg-match-soft" : "border-slate-200 hover:border-slate-300"}`}>
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${method === m.key ? "bg-match text-white" : "bg-slate-100 text-slate-500"}`}><m.icon size={18} /></div>
                    <div><p className="font-bold text-slate-800 text-sm">{t(m.title)}</p><p className="text-xs text-slate-500">{t(m.hint)}</p></div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-3 pt-5 border-t border-slate-100">
              <button type="button" onClick={() => navigate(-1)} className="px-6 py-3 border border-slate-300 text-slate-700 rounded-xl font-medium hover:bg-slate-50 transition-colors">
                {t("Cancel")}
              </button>
              <button type="submit" disabled={loading || !court || title.length < 3}
                className="flex-1 bg-match hover:bg-match-dark disabled:opacity-50 disabled:cursor-not-allowed text-white py-3 rounded-xl font-bold shadow-md shadow-match/25 transition-all text-lg">
                {loading ? t("Processing...") : courtTotal !== null ? t("Create Match & Pay RM {amount}", { amount: rm(courtTotal) }) : t("Create Match & Pay")}
              </button>
            </div>
          </form>
        </div>

        {/* Right: Preview card (looks like the lobby card) */}
        <div className="w-full lg:w-[340px]">
          <div className="sticky top-24 space-y-4">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">{t("Lobby preview")}</h3>
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-lg overflow-hidden">
              <div className="h-1.5 bg-match" />
              <div className="p-5">
                <div className="flex justify-between items-start gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-match-soft text-match text-xs font-bold uppercase tracking-wide"><SportIcon size={13} /> {t(form.sport)}</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase bg-brand-dark text-white"><Crown size={11} /> {t("Host")}</span>
                </div>
                <h4 className={`font-display text-2xl font-bold uppercase italic leading-tight mt-3 break-words ${title ? "text-brand-dark" : "text-slate-300"}`}>
                  {title || t("Your match name")}
                </h4>
                <p className="text-sm text-slate-500">{t("Hosted by")} <span className="font-medium text-slate-700">{t("You")}</span> · {t(form.level)}</p>
                <div className="mt-4 space-y-2 text-sm text-slate-600">
                  <p className="flex items-center gap-2.5"><MapPin size={15} className="text-match" /> {court?.facilityName ?? t("Court")}</p>
                  <p className="flex items-center gap-2.5"><Calendar size={15} className="text-match" /> {form.date || t("Date")}</p>
                  <p className="flex items-center gap-2.5"><Clock size={15} className="text-match" /> {startTime} – {endTime}</p>
                  <p className="flex items-center gap-2.5 font-semibold text-slate-700"><Users size={15} className="text-match" /> {t("{joined}/{total} players", { joined: 1, total: players })}</p>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 border-l-4 border-l-match p-4 rounded-xl text-sm text-slate-600 flex items-start gap-3">
              <Info className="shrink-0 mt-0.5 text-match" size={18} />
              {courtTotal !== null && court?.rate != null ? (
                <p>
                  {tr("As the host, you pay for the court: {price}.", { price: <strong className="text-brand-dark">RM {rm(court.rate)}/{t("hr")} × {form.duration}{t("h")} = RM {rm(courtTotal)}</strong> })}{" "}
                  {tr("The court booking is {nonRefundable}, even if you cancel the match.", { nonRefundable: <strong className="text-brand-dark">{t("non-refundable")}</strong> })}
                </p>
              ) : (
                <p>{t("Choose a date, time and court to see the court price. Court bookings are non-refundable.")}</p>
              )}
            </div>
          </div>
        </div>
      </div>
      {confirmDialog}
    </div>
  );
}
