import { apiFetch } from "../../api";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Users, Trophy, MapPin, Calendar, Clock, AlignLeft, Timer, Type, Gauge, Info, Crown, CreditCard, Landmark, Check } from "lucide-react";
import {
  minBookingDate, hourLabel, isPastSlot, startHourOptions, firstAvailableHour,
  durationOptions, endTimeLabel, maxDurationFrom, rm,
} from "../../time";
import { useConfirm } from "../../components/ConfirmDialog";
import { DateInput, KindTag, Notice, sportIcon, inputMatchCls, btn } from "../../components/brand";
import { t, tn, tr } from "../../i18n";
import { pauseForPayment } from "../../session";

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
    facilityIDs: [] as number[], // one or more courts
    date: "",
    hour: 20,      // start hour 8..25 (24 = 00:00 next day)
    duration: 1,   // 1-6 hours
    level: "Intermediate",
    players: DEFAULT_PLAYERS.Futsal,
    description: "",
  });

  const [playersEdited, setPlayersEdited] = useState(false); // until then, the number follows sport x courts

  const [courts, setCourts] = useState<Court[]>([]);
  const [courtsLoading, setCourtsLoading] = useState(false);
  const [courtsError, setCourtsError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [method, setMethod] = useState<"card" | "fpx">("card"); // both are paid on Stripe's page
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

  /** Selects courts; the suggested number of players grows with them unless the host typed their own. */
  const withCourts = (f: typeof form, facilityIDs: number[]) => ({
    ...f, facilityIDs, players: playersEdited ? f.players : DEFAULT_PLAYERS[f.sport] * Math.max(facilityIDs.length, 1),
  });

  // Keep the selection valid when the slot changes: drop courts that aren't free, default to the first free one
  useEffect(() => {
    if (courts.length === 0) return;
    const free = courts.filter((c) => c.status === "Available").map((c) => c.facilityID);
    setForm((f) => {
      const kept = f.facilityIDs.filter((id) => free.includes(id));
      return withCourts(f, kept.length ? kept : free.slice(0, 1));
    });
  }, [courts]);

  const picked = courts.filter((c) => form.facilityIDs.includes(c.facilityID) && c.status === "Available");
  const courtNames = picked.map((c) => c.facilityName).join(", ");
  const toggleCourt = (id: number) =>
    setForm((f) => withCourts(f, f.facilityIDs.includes(id) ? f.facilityIDs.filter((x) => x !== id) : [...f.facilityIDs, id]));
  const MAX_PLAYERS = 100; // sanity cap only; no per-court limit
  const players = Math.min(Math.max(form.players || 2, 2), MAX_PLAYERS);
  const courtTotal = picked.length ? picked.reduce((sum, c) => sum + (c.subtotal ?? 0), 0) : null;
  const SportIcon = sportIcon(form.sport);

  const changeSport = (sport: string) => {
    setPlayersEdited(false);
    setForm({ ...form, sport, facilityIDs: [], players: DEFAULT_PLAYERS[sport] });
  };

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
    if (!picked.length) return setError(t("Please choose at least one available court."));

    // Double confirmation: match details, then payment
    const ok = await confirm([
      {
        title: t("Create this match?"),
        message: (
          <>
            <p className="font-display text-xl font-bold uppercase italic text-match">{title}</p>
            <p>{tr("{sport} at {court}", { sport: <strong>{t(form.sport)}</strong>, court: courtNames })}</p>
            <p>{form.date}, {startTime} – {endTime} ({tn(form.duration, "{n} Hour", "{n} Hours")})</p>
            <p>{t(form.level)} · {t("{n} players (including you)", { n: players })}</p>
          </>
        ),
        confirmText: t("Details are correct"),
      },
      {
        title: t(picked.length > 1 ? "Pay RM {amount} for the courts?" : "Pay RM {amount} for the court?", { amount: rm(courtTotal ?? 0) }),
        message: (
          <>
            {method === "card"
              ? <p>{tn(picked.length, "You'll be taken to our secure payment page (Stripe). Your court is held for 30 minutes while you pay.", "You'll be taken to our secure payment page (Stripe). Your courts are held for 30 minutes while you pay.")}</p>
              : <p>{tn(picked.length, "You'll choose your bank on our secure payment page (Stripe), then approve the payment in your online banking. Your court is held for 30 minutes while you pay.", "You'll choose your bank on our secure payment page (Stripe), then approve the payment in your online banking. Your courts are held for 30 minutes while you pay.")}</p>}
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
      // Laravel reserves the courts, creates the match, and returns a Stripe Checkout link
      const res = await apiFetch("/matches", {
        method: "POST",
        body: JSON.stringify({
          title,
          facilityIDs: picked.map((c) => c.facilityID),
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

      if (data.success && data.checkoutUrl) {
        pauseForPayment();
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
      <section className="rounded-3xl bg-speed-match hero-3d text-white p-6 md:p-8">
        <KindTag kind="match" solid />
        <h2 className="font-display text-5xl md:text-6xl font-bold uppercase italic tracking-tight mt-3 leading-none num-3d-light">{t("Host a Social Match")}</h2>
        <Users size={200} className="absolute -right-6 -bottom-10 text-white/[0.06] pointer-events-none" />
      </section>

      <div className="flex flex-col xl:flex-row gap-6">
        {/* Left: Form */}
        <div className="flex-1 surface-3d bg-white rounded-2xl overflow-hidden">
          <div className="h-1.5 bg-match bar-3d" />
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
                    className="px-3 py-2 lg:px-2.5 lg:py-1 rounded-full bg-match-soft text-match text-xs font-semibold hover:bg-match hover:text-white transition-colors">{idea}</button>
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
                <DateInput required min={minBookingDate()} value={form.date} className={inputMatchCls} onChange={(e) => changeDate(e.target.value)} />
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
                  <div className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm bg-slate-100 inset-3d font-semibold text-slate-800">{endTime}</div>
                  <Clock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                </div>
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
                    onChange={(e) => { setPlayersEdited(true); setForm({ ...form, players: Number(e.target.value) }); }}
                    onBlur={() => setForm({ ...form, players })} />
                  <Users className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={17} />
                </div>
              </div>

              <div className="md:col-span-2" role="group" aria-label={t("Courts")}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <Label>{t("Courts")}</Label>
                  {slotReady && <span className="text-xs text-slate-500 mb-1.5">{t("Tap courts to select one or more.")}</span>}
                </div>
                {courtsError ? <p className="text-sm text-red-600">{courtsError}</p>
                  : !slotReady || courtsLoading || !courts.length ? (
                    <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl text-sm bg-slate-100 inset-3d text-slate-500">
                      <MapPin size={17} className="shrink-0" /> {!slotReady ? t("Choose date & time first") : courtsLoading ? t("Checking courts...") : t("No courts free at this time")}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {courts.map((c) => {
                        const free = c.status === "Available";
                        const on = free && form.facilityIDs.includes(c.facilityID);
                        return (
                          <button type="button" key={c.facilityID} disabled={!free} aria-pressed={on} onClick={() => toggleCourt(c.facilityID)}
                            className={`flex items-center gap-3 p-3 rounded-xl border-2 text-left transition ${on ? "border-match bg-match-soft" : free ? "raised-3d bg-white border-transparent hover:border-slate-300" : "border-slate-100 opacity-50 cursor-not-allowed"}`}>
                            <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${on ? "chip-3d bg-match text-white" : "bg-slate-100 text-slate-500"}`}>{on ? <Check size={16} /> : <SportIcon size={16} />}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold text-slate-800 break-words">{c.facilityName}</span>
                              <span className="block text-xs text-slate-500">{free ? `RM ${rm(c.rate ?? 0)}/${t("hr")}` : t(c.status)}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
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

            {/* Payment method for the court */}
            <div>
              <Label>{t("Pay for the court with")}</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {([
                  { key: "card", icon: CreditCard, title: "Card", hint: "Visa / Mastercard via Stripe" },
                  { key: "fpx", icon: Landmark, title: "Online Banking (FPX)", hint: "Pay from your Malaysian bank account" },
                ] as const).map((m) => (
                  <button key={m.key} type="button" onClick={() => setMethod(m.key)}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border-2 text-left transition-all ${method === m.key ? "border-match bg-match-soft shadow-[0_0_0_4px_rgba(37,99,235,.12)]" : "raised-3d bg-white border-transparent hover:border-slate-300"}`}>
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${method === m.key ? "chip-3d bg-match text-white" : "bg-slate-100 text-slate-500"}`}><m.icon size={18} /></div>
                    <div><p className="font-bold text-slate-800 text-sm">{t(m.title)}</p><p className="text-xs text-slate-500">{t(m.hint)}</p></div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-3 pt-5 border-t border-slate-100">
              <button type="button" onClick={() => navigate(-1)} className={`${btn.ghost} px-6 py-3`}>
                {t("Cancel")}
              </button>
              <button type="submit" disabled={loading || courtsLoading || !picked.length || title.length < 3}
                className={`${btn.match} flex-1 py-3 text-lg font-bold`}>
                {loading ? t("Processing...") : courtTotal !== null ? t("Create Match & Pay RM {amount}", { amount: rm(courtTotal) }) : t("Create Match & Pay")}
              </button>
            </div>
          </form>
        </div>

        {/* Right: Preview card (looks like the lobby card) */}
        <div className="w-full xl:w-[340px]">
          <div className="sticky top-24 space-y-4">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">{t("Lobby preview")}</h3>
            <div className="surface-3d lift-3d bg-white rounded-2xl overflow-hidden">
              <div className="h-1.5 bg-match bar-3d" />
              <div className="p-5">
                <div className="flex justify-between items-start gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-match chip-3d text-white text-xs font-bold uppercase tracking-wide"><SportIcon size={13} /> {t(form.sport)}</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase bg-brand-dark text-white"><Crown size={11} /> {t("Host")}</span>
                </div>
                <h4 className={`font-display text-2xl font-bold uppercase italic leading-tight mt-3 break-words ${title ? "text-brand-dark" : "text-slate-300"}`}>
                  {title || t("Your match name")}
                </h4>
                <p className="text-sm text-slate-500">{t("Hosted by")} <span className="font-medium text-slate-700">{t("You")}</span> · {t(form.level)}</p>
                <div className="mt-4 space-y-2 text-sm text-slate-600">
                  <p className="flex items-center gap-2.5"><MapPin size={15} className="text-match shrink-0" /> {courtNames || t("Court")}</p>
                  <p className="flex items-center gap-2.5"><Calendar size={15} className="text-match" /> {form.date || t("Date")}</p>
                  <p className="flex items-center gap-2.5"><Clock size={15} className="text-match" /> {startTime} – {endTime}</p>
                  <p className="flex items-center gap-2.5 font-semibold text-slate-700"><Users size={15} className="text-match" /> {t("{joined}/{total} players", { joined: 1, total: players })}</p>
                </div>
              </div>
            </div>

            <div className="surface-3d bg-white border-l-4 !border-l-match p-4 rounded-xl text-sm text-slate-600 flex items-start gap-3">
              <Info className="shrink-0 mt-0.5 text-match" size={18} />
              {courtTotal !== null ? (
                <p>
                  {picked.length === 1
                    ? tr("As the host, you pay for the court: {price}.", { price: <strong className="text-brand-dark">RM {rm(picked[0].rate ?? 0)}/{t("hr")} × {form.duration}{t("h")} = RM {rm(courtTotal)}</strong> })
                    : tr("As the host, you pay for the {n} courts: {price}.", { n: picked.length, price: <strong className="text-brand-dark">{picked.map((c) => `RM ${rm(c.subtotal ?? 0)}`).join(" + ")} = RM {rm(courtTotal)}</strong> })}{" "}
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
