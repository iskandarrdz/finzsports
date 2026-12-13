import { apiFetch } from "../../api";
import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router";
import { Search, Filter, Plus, Users, MapPin, Calendar, Clock, Trophy, Crown, ArrowRight } from "lucide-react";
import { t, tn } from "../../i18n";
import { PageHeader, StatusBadge, EmptyState, Spinner, KindTag, sportIcon, titleCase, btn, inputMatchCls } from "../../components/brand";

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

type Tab = "open" | "mine";

export default function MatchLobby() {
  const [tab, setTab] = useState<Tab>("open");
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [sport, setSport] = useState("All");
  const [level, setLevel] = useState("All");

  useEffect(() => {
    setLoading(true);
    setError("");
    apiFetch(`/matches?scope=${tab}`)
      .then((res) => res.json())
      .then((data) => data.success ? setMatches(data.matches) : setError(data.message || t("Failed to load matches.")))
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

  const actionLabel = (m: MatchSummary) =>
    t(m.isHost ? "Manage Match"
    : m.isJoined ? "View (Joined)"
    : m.status === "Open" ? "View & Join"
    : "View Details");

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-speed-match text-white p-6 md:p-8">
        <div className="relative z-10 max-w-xl">
          <KindTag kind="match" solid />
          <h2 className="font-display text-4xl md:text-5xl font-bold uppercase italic tracking-tight mt-3 leading-none">{t("Match Lobby")}</h2>
          <p className="text-white/75 mt-2">{t("Join an open game with other residents, or host your own and let players fill the court.")}</p>
          <div className="flex flex-wrap gap-2 mt-5">
            <Link to="/user/matches/create" className={`${btn.match} bg-white !text-match hover:!bg-match-soft shadow-none`}><Plus size={18} /> {t("Host a Match")}</Link>
            <Link to="/user/booking" className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/25 text-white/85 hover:bg-white/10 text-sm font-semibold">
              {t("Just need a court? Book one")} <ArrowRight size={15} />
            </Link>
          </div>
        </div>
        <Users size={220} className="absolute -right-8 -bottom-12 text-white/[0.06] pointer-events-none" />
      </section>

      {/* Tabs + filters */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-4 flex flex-col lg:flex-row gap-3 lg:items-center">
        <div className="inline-flex p-1 rounded-xl bg-slate-100 shrink-0">
          {([["open", "Open Matches"], ["mine", "My Matches"]] as [Tab, string][]).map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)}
              className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition ${tab === key ? "bg-match text-white shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
              {t(label)}
            </button>
          ))}
        </div>
        <div className="flex-1 relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Search by match name, court, host...")} className={`${inputMatchCls} pl-10`} />
        </div>
        <div className="flex gap-3">
          <div className="relative w-full lg:w-44">
            <Trophy className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
            <select value={sport} onChange={(e) => setSport(e.target.value)} className={`${inputMatchCls} pl-10 appearance-none`}>
              <option value="All">{t("All Sports")}</option>
              {["Futsal", "Badminton", "Pickleball"].map((s) => <option key={s} value={s}>{t(s)}</option>)}
            </select>
          </div>
          <div className="relative w-full lg:w-44">
            <Filter className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
            <select value={level} onChange={(e) => setLevel(e.target.value)} className={`${inputMatchCls} pl-10 appearance-none`}>
              <option value="All">{t("All Skill Levels")}</option>
              {["Beginner", "Intermediate", "Advanced", "All Levels"].map((l) => <option key={l} value={l}>{t(l)}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Matches grid */}
      {loading ? <Spinner label={t("Loading matches...")} />
        : error ? <div className="text-center py-10 text-red-600">{error}</div>
        : visible.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm">
            <EmptyState icon={Users} title={t(matches.length > 0 ? "No matches match your filters."
              : tab === "mine" ? "You haven't hosted or joined any upcoming matches."
              : "No open matches right now.")}>
              {matches.length > 0 ? t("Try clearing the search or filters.") : <Link to="/user/matches/create" className="font-semibold text-match">{t("Be the first to host one →")}</Link>}
            </EmptyState>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {visible.map((m) => {
              const Icon = sportIcon(m.sport);
              const pct = Math.min(100, Math.round((m.joined / Math.max(1, m.total)) * 100));
              return (
                <Link key={m.id} to={`/user/matches/${m.id}`}
                  className="group bg-white rounded-2xl border border-slate-200/80 shadow-sm hover:shadow-lg hover:-translate-y-0.5 hover:border-match/40 transition-all overflow-hidden flex flex-col">
                  <div className="h-1.5 bg-match" />
                  <div className="p-5 flex-1 flex flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-match-soft text-match text-xs font-bold uppercase tracking-wide">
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
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full bg-match" style={{ width: `${pct}%` }} /></div>
                    </div>
                  </div>
                  <div className="px-5 py-3 border-t border-slate-100 bg-match-soft/50 flex items-center justify-between text-sm font-bold text-match">
                    {actionLabel(m)} <ArrowRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
    </div>
  );
}
