import { apiFetch } from "../../api";
import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router";
import { Search, Filter, Plus, Users, MapPin, Calendar, Clock, Trophy, Crown, ArrowRight, Sparkles, SlidersHorizontal } from "lucide-react";
import { t, tn } from "../../i18n";
import { StatusBadge, EmptyState, Spinner, KindTag, Meter, sportIcon, titleCase, btn, inputMatchCls, seg, saveUser, useCurrentUser } from "../../components/brand";

export type MatchSummary = {
  id: number;
  title: string;
  sport: string;
  facility: string;
  location: string | null;
  host: string;
  level: string;
  description: string | null;
  date: string;
  dateISO: string;
  time: string;
  endTime: string;
  duration: number;
  joined: number;
  total: number;
  slots: number;
  courtCount?: number;
  courtTotal: string;
  status: "Open" | "Full" | "In Progress" | "Completed" | "Cancelled";
  isHost: boolean;
  isJoined: boolean;
};

/** Skill levels as intensity steps of the match blue (no traffic-light colours). */
export const levelBadge = (level: string) =>
  level === "Beginner" ? "bg-match-soft text-match"
  : level === "Intermediate" ? "bg-match/20 text-match-dark"
  : level === "Advanced" ? "bg-match-dark text-white"
  : "bg-slate-100 text-slate-700"; // All Levels

const actionLabel = (m: MatchSummary) =>
  t(m.isHost ? "Manage Match"
  : m.isJoined ? "View (Joined)"
  : m.status === "Open" ? "View & Join"
  : "View Details");

type Tab = "open" | "mine";
type Recommendations = "off" | "setup" | "on";

export default function MatchLobby() {
  const [tab, setTab] = useState<Tab>("open");
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const user = useCurrentUser();
  const [recommendations, setRecommendations] = useState<Recommendations>("off");
  const [recommendedIDs, setRecommendedIDs] = useState<number[]>([]);

  const [search, setSearch] = useState("");
  const [sport, setSport] = useState("All");
  const [level, setLevel] = useState("All");

  useEffect(() => {
    setLoading(true);
    setError("");
    apiFetch(`/matches?scope=${tab}`)
      .then((res) => res.json())
      .then((data) => {
        if (!data.success) return setError(data.message || t("Failed to load matches."));
        setMatches(data.matches);
        setRecommendations(data.recommendations ?? "off"); // only sent for open matches
        setRecommendedIDs(data.recommended ?? []);
      })
      .catch(() => setError(t("Failed to load matches.")))
      .finally(() => setLoading(false));
  }, [tab]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return matches.filter((m) =>
      (sport === "All" || m.sport === sport) &&
      (level === "All" || m.level === level) &&
      (!q || [m.title, m.sport, m.facility, m.host, m.location ?? "", m.description ?? ""].some((v) => (v || "").toLowerCase().includes(q)))
    );
  }, [matches, search, sport, level]);

  // Shown above the full list, and out of the way while the member searches for something specific
  const browsing = !loading && !error && tab === "open" && !search.trim() && sport === "All" && level === "All";
  const recommended = recommendedIDs.flatMap((id) => matches.find((m) => m.id === id) ?? []);
  const reasonFor = (m: MatchSummary) => [
    user?.favouriteSports?.includes(m.sport) && t("Your sport"),
    user?.skillLevel && t(m.level === user.skillLevel ? "Your level" : "All levels welcome"),
  ].filter(Boolean).join(" · ");

  const turnOff = async () => {
    setRecommendations("off");
    const res = await apiFetch("/profile/match-preferences", {
      method: "PUT",
      body: JSON.stringify({ favouriteSports: user?.favouriteSports ?? [], skillLevel: user?.skillLevel ?? null, recommendMatches: false }),
    }).then((x) => x.json()).catch(() => null);
    if (res?.success) saveUser(res.user);
    else setRecommendations("setup");
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Hero */}
      <section className="rounded-3xl bg-speed-match hero-3d text-white p-6 md:p-8">
        <div className="max-w-xl">
          <KindTag kind="match" solid />
          <h2 className="font-display text-5xl md:text-6xl font-bold uppercase italic tracking-tight mt-3 leading-none num-3d-light">{t("Match Lobby")}</h2>
          <div className="flex flex-wrap gap-3 mt-6">
            <Link to="/user/matches/create" className={`${btn.match} font-display text-lg uppercase italic`}><Plus size={18} /> {t("Host a Match")}</Link>
            <Link to="/user/booking" className={`${btn.glass} text-sm`}>
              {t("Just need a court? Book one")} <ArrowRight size={15} />
            </Link>
          </div>
        </div>
        <Users size={220} className="absolute -right-8 -bottom-12 text-white/[0.06] pointer-events-none" />
      </section>

      {/* Tabs + filters */}
      <div className="surface-3d bg-white rounded-2xl p-4 flex flex-col xl:flex-row gap-3 xl:items-center">
        <div className={`${seg.track} shrink-0`}>
          {([["open", "Open Matches"], ["mine", "My Matches"]] as [Tab, string][]).map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)}
              className={seg.itemMatch(tab === key)}>
              {t(label)}
            </button>
          ))}
        </div>
        <div className="flex-1 relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Search by match name, court, host...")} className={`${inputMatchCls} pl-10`} />
        </div>
        <div className="flex gap-3">
          <div className="relative w-full xl:w-44">
            <Trophy className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
            <select value={sport} onChange={(e) => setSport(e.target.value)} className={`${inputMatchCls} pl-10 appearance-none`}>
              <option value="All">{t("All Sports")}</option>
              {["Futsal", "Badminton", "Pickleball"].map((s) => <option key={s} value={s}>{t(s)}</option>)}
            </select>
          </div>
          <div className="relative w-full xl:w-44">
            <Filter className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
            <select value={level} onChange={(e) => setLevel(e.target.value)} className={`${inputMatchCls} pl-10 appearance-none`}>
              <option value="All">{t("All Skill Levels")}</option>
              {["Beginner", "Intermediate", "Advanced", "All Levels"].map((l) => <option key={l} value={l}>{t(l)}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Recommended for you: from the favourite sports and skill level in the profile */}
      {browsing && recommendations === "setup" && (
        <div className="surface-3d bg-white border-l-4 !border-l-match rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-match chip-3d text-white flex items-center justify-center shrink-0"><Sparkles size={20} /></div>
          <div className="flex-1">
            <p className="font-bold text-slate-800">{t("Get matches recommended for you")}</p>
            <p className="text-sm text-slate-500">{t("Tell us your favourite sport and skill level.")}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={turnOff} className={`${btn.ghost} text-sm`}>{t("No thanks")}</button>
            <Link to="/user/profile#match-preferences" className={`${btn.match} text-sm`}>{t("Set it up")}</Link>
          </div>
        </div>
      )}
      {browsing && recommendations === "on" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-2xl font-bold uppercase italic text-brand-dark flex items-center gap-2"><Sparkles size={20} className="text-match" /> {t("Recommended for you")}</h3>
            <Link to="/user/profile#match-preferences" className="text-sm font-semibold text-match flex items-center gap-1.5"><SlidersHorizontal size={14} /> {t("Change")}</Link>
          </div>
          {recommended.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {recommended.map((m) => <MatchCard key={m.id} m={m} reason={reasonFor(m)} />)}
            </div>
          ) : <p className="surface-3d bg-white rounded-2xl p-4 text-sm text-slate-500">{t("No open match fits your sport and level right now.")}</p>}
          {matches.length > 0 && <h3 className="font-display text-2xl font-bold uppercase italic text-brand-dark pt-4">{t("All open matches")}</h3>}
        </section>
      )}

      {/* Matches grid */}
      {loading ? <Spinner label={t("Loading matches...")} />
        : error ? <div className="text-center py-10 text-red-600">{error}</div>
        : visible.length === 0 ? (
          <div className="surface-3d bg-white rounded-2xl">
            <EmptyState icon={Users} title={t(matches.length > 0 ? "No matches match your filters."
              : tab === "mine" ? "You haven't hosted or joined any upcoming matches."
              : "No open matches right now.")}>
              {matches.length > 0 ? t("Try clearing the search or filters.") : <Link to="/user/matches/create" className="font-semibold text-match">{t("Be the first to host one →")}</Link>}
            </EmptyState>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {visible.map((m) => <MatchCard key={m.id} m={m} />)}
          </div>
        )}
    </div>
  );
}

/** One match in the lobby. `reason` says why it is recommended. */
function MatchCard({ m, reason }: { m: MatchSummary; reason?: string }) {
  const Icon = sportIcon(m.sport);
  const pct = Math.min(100, Math.round((m.joined / Math.max(1, m.total)) * 100));
  return (
    <Link to={`/user/matches/${m.id}`}
      className="group surface-3d lift-3d bg-white rounded-2xl hover:!border-match/40 overflow-hidden flex flex-col">
      <div className="h-1.5 bg-match bar-3d" />
      <div className="p-5 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-match chip-3d text-white text-xs font-bold uppercase tracking-wide">
            <Icon size={13} /> {t(m.sport)}
          </span>
          <div className="flex gap-1.5 flex-wrap justify-end">
            {m.isHost && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase bg-brand-dark text-white"><Crown size={11} /> {t("Host")}</span>}
            {!m.isHost && m.isJoined && <span className="px-2 py-0.5 rounded-md text-[11px] font-bold uppercase bg-match text-white">{t("Joined")}</span>}
            <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${levelBadge(m.level)}`}>{t(m.level)}</span>
          </div>
        </div>

        <h4 className="font-display text-2xl font-bold uppercase italic leading-tight text-brand-dark mt-3 line-clamp-2 group-hover:text-match transition-colors">{m.title}</h4>
        <p className="text-sm text-slate-500 mt-0.5">{t("Hosted by")} <span className="font-medium text-slate-700">{m.isHost ? t("You") : titleCase(m.host)}</span></p>
        {m.description && <p className="mt-2 text-sm text-slate-600 line-clamp-2 break-words">{m.description}</p>}
        {reason && <p className="mt-2 self-start inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-match-soft text-match text-xs font-bold"><Sparkles size={12} className="shrink-0" /> {reason}</p>}

        <div className="mt-4 space-y-2 text-sm text-slate-600">
          <p className="flex items-center gap-2.5"><MapPin size={15} className="text-match shrink-0" /> {m.facility}</p>
          <p className="flex items-center gap-2.5"><Calendar size={15} className="text-match shrink-0" /> {m.date}</p>
          <p className="flex items-center gap-2.5"><Clock size={15} className="text-match shrink-0" /> {m.time} – {m.endTime} ({m.duration}{t("h")})</p>
        </div>

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between text-sm mb-1.5">
            <span className="font-semibold text-slate-700 flex items-center gap-1.5"><Users size={15} className="text-match" /> {t("{joined}/{total} players", { joined: m.joined, total: m.total })}</span>
            {m.status === "Open"
              ? <span className="text-xs font-bold text-match">{tn(m.slots, "{n} slot left", "{n} slots left")}</span>
              : <StatusBadge status={m.status} />}
          </div>
          <Meter pct={pct} className="bg-match" />
        </div>
      </div>
      <div className="px-5 py-3 border-t border-slate-100 bg-match-soft/60 flex items-center justify-between text-sm font-bold text-match">
        {actionLabel(m)} <ArrowRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
      </div>
    </Link>
  );
}
