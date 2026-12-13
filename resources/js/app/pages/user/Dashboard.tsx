import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  CalendarDays, Users, Star, Clock, ChevronRight, MapPin, Timer, Wallet, Ticket, Zap,
  Activity, Bell, CreditCard, Gift, CalendarCheck, Plus, ArrowRight, Flame,
} from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { apiFetch } from "../../api";
import { t, tn, tr } from "../../i18n";
import { Panel, StatCard, StatusBadge, EmptyState, Spinner, money, timeAgo, firstName, sportIcon, KindTag } from "../../components/brand";

type Booking = { id: number; ref: string; facility: string; location: string; sport: string; date: string; time: string; endTime: string; startsAt: string; inProgress: boolean; matchID: number | null; matchTitle: string | null };
type Match = { id: number; title: string; sport: string; facility: string; date: string; time: string; endTime: string; joined: number; total: number; level: string; status: string; isHost: boolean };
type Dash = {
  user: { name: string; username: string; points: number; memberSince: string; tier: string; lifetimePoints: number; nextTier: string | null; pointsToNextTier: number; tierProgress: number };
  stats: { upcomingBookings: number; hoursPlayed: number; sessionsPlayed: number; totalSpent: number; matchesPlayed: number; openMatches: number; activeVouchers: number };
  upcoming: Booking[];
  myMatches: Match[];
  courts: { label: string; hour: string; sports: { sport: string; total: number; available: number; inUse: number; maintenance: number }[] };
  monthly: { month: string; hours: number; sessions: number }[];
  sportMix: { sport: string; hours: number; sessions: number }[];
  activity: { id: string; type: string; title: string; message: string; at: string; link: string }[];
};

const FEED_ICON: Record<string, typeof Bell> = { booking: CalendarCheck, payment: CreditCard, match: Users, rewards: Gift, reminder: Clock };

function countdown(iso: string) {
  const mins = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  if (mins <= 0) return t("On court now");
  if (mins < 60) return t("Starts in {n} min", { n: mins });
  if (mins < 1440) return t("Starts in {h}h {m}m", { h: Math.floor(mins / 60), m: mins % 60 });
  return tn(Math.floor(mins / 1440), "In {n} day", "In {n} days");
}

function greeting() {
  const h = new Date().getHours();
  return t(h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening");
}

export default function UserDashboard() {
  const [data, setData] = useState<Dash | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/dashboard")
      .then((r) => r.json())
      .then((d) => (d.success ? setData(d) : setError(d.message || t("Could not load your dashboard."))))
      .catch(() => setError(t("Failed to connect to the server.")));
  }, []);

  if (error) return <div className="p-4 rounded-xl bg-red-50 text-red-700 font-medium">{error}</div>;
  if (!data) return <Spinner label={t("Loading your dashboard...")} />;

  const { user, stats, upcoming, myMatches, courts, monthly, sportMix, activity } = data;
  const next = upcoming[0];
  const maxSport = Math.max(1, ...sportMix.map((s) => s.hours));
  const NextIcon = sportIcon(next?.sport);

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-speed text-white shadow-xl">
        <div className="relative z-10 grid lg:grid-cols-5 gap-6 p-6 md:p-8">
          <div className="lg:col-span-3">
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-white/60">{greeting()}</p>
            <h2 className="font-display text-4xl md:text-5xl font-bold uppercase italic leading-none mt-2">
              {firstName(user.name)}, <span className="text-brand-primary">{t("let's play.")}</span>
            </h2>
            <p className="text-white/70 mt-3 max-w-lg">
              {stats.upcomingBookings > 0
                ? `${tn(stats.upcomingBookings, "You have {n} upcoming session.", "You have {n} upcoming sessions.")} ${stats.openMatches > 0 ? tn(stats.openMatches, "{n} open match is looking for players.", "{n} open matches are looking for players.") : ""}`
                : t("No sessions lined up yet. Grab a court or jump into an open match.")}
            </p>
            <div className="flex flex-wrap gap-3 mt-6">
              <Link to="/user/booking" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand-primary hover:bg-brand-red-dark font-display text-lg font-bold uppercase italic tracking-wide shadow-lg shadow-brand-primary/40 transition-colors">
                <CalendarDays size={18} /> {t("Book a Court")}
              </Link>
              <Link to="/user/matches" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-match hover:bg-match-dark shadow-lg shadow-match/40 font-display text-lg font-bold uppercase italic tracking-wide transition-colors">
                <Users size={18} /> {t("Find a Match")}
              </Link>
            </div>
          </div>

          {/* Next session */}
          <div className="lg:col-span-2">
            {next ? (
              <Link to={next.matchID ? `/user/matches/${next.matchID}` : "/user/my-bookings"} className={`block h-full rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 border-l-4 ${next.matchID ? "border-l-match" : "border-l-brand-primary"} p-5 hover:bg-white/15 transition-colors`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-widest text-white/60">{t(next.matchID ? "Next match" : "Next session")}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full bg-brand-primary"><Timer size={12} /> {countdown(next.startsAt)}</span>
                </div>
                <div className="flex items-center gap-4 mt-4">
                  <div className={`w-14 h-14 rounded-2xl bg-white flex items-center justify-center shrink-0 ${next.matchID ? "text-match" : "text-brand-primary"}`}><NextIcon size={28} /></div>
                  <div className="min-w-0">
                    <p className="font-display text-2xl font-bold uppercase leading-tight truncate">{next.matchTitle ?? next.facility}</p>
                    <p className="text-white/70 text-sm flex items-center gap-1"><MapPin size={13} /> {next.matchID ? `${next.facility} · ` : ""}{next.location}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 mt-5">
                  <div className="rounded-xl bg-black/25 px-3 py-2"><p className="text-[11px] uppercase text-white/50">{t("Date")}</p><p className="font-semibold">{next.date}</p></div>
                  <div className="rounded-xl bg-black/25 px-3 py-2"><p className="text-[11px] uppercase text-white/50">{t("Time")}</p><p className="font-semibold">{next.time} – {next.endTime}</p></div>
                </div>
                <div className="mt-3"><KindTag kind={next.matchID ? "match" : "court"} solid label={t(next.matchID ? "Social Match · you host" : "Court Booking")} /></div>
              </Link>
            ) : (
              <div className="h-full rounded-2xl border-2 border-dashed border-white/20 p-6 flex flex-col items-center justify-center text-center">
                <CalendarDays size={32} className="text-white/40" />
                <p className="font-display text-xl font-bold uppercase mt-2">{t("No upcoming session")}</p>
                <p className="text-white/60 text-sm">{t("Courts open 08:00 – 02:00 daily.")}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard tone="dark" label={t("Reward points")} icon={Star} value={user.points.toLocaleString()}
          hint={<Link to="/user/rewards" className="inline-flex items-center gap-1 hover:text-white">{stats.activeVouchers > 0 ? tn(stats.activeVouchers, "{n} voucher ready", "{n} vouchers ready") : t("Redeem rewards")} <ChevronRight size={14} /></Link>} />
        <StatCard label={t("Upcoming")} icon={CalendarCheck} value={stats.upcomingBookings} hint={t("Confirmed sessions")} />
        <StatCard label={t("Hours played")} icon={Flame} value={stats.hoursPlayed} hint={`${tn(stats.sessionsPlayed, "{n} session", "{n} sessions")} · ${tn(stats.matchesPlayed, "{n} match", "{n} matches")}`} />
        <StatCard label={t("Total spent")} icon={Wallet} value={<span className="text-3xl">{money(stats.totalSpent)}</span>} hint={t("Member since {date}", { date: user.memberSince })} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          {/* Upcoming list */}
          <Panel title={t("Upcoming Sessions")} icon={CalendarDays} bodyClassName=""
            action={<Link to="/user/my-bookings" className="text-sm font-semibold text-brand-primary hover:text-brand-red-dark flex items-center gap-1">{t("All bookings")} <ArrowRight size={14} /></Link>}>
            {upcoming.length === 0 ? (
              <EmptyState icon={CalendarDays} title={t("Nothing booked yet")}>
                <Link to="/user/booking" className="text-brand-primary font-semibold">{t("Book your first court →")}</Link>
              </EmptyState>
            ) : (
              <ul className="divide-y divide-slate-100">
                {upcoming.map((b) => {
                  const Icon = sportIcon(b.sport);
                  const [dow, rest] = b.date.split(", ");
                  return (
                    <li key={b.id} className={`flex items-center gap-4 px-5 py-3.5 border-l-4 ${b.matchID ? "border-l-match hover:bg-match-soft/40" : "border-l-brand-primary hover:bg-slate-50/70"}`}>
                      <div className="w-14 text-center shrink-0 rounded-xl bg-brand-cream py-1.5">
                        <p className={`text-[10px] font-bold uppercase ${b.matchID ? "text-match" : "text-brand-primary"}`}>{dow}</p>
                        <p className="font-display text-lg font-bold leading-none text-brand-dark">{rest?.split(" ")[1]}</p>
                        <p className="text-[10px] uppercase text-slate-500">{rest?.split(" ")[0]}</p>
                      </div>
                      <div className={`w-9 h-9 rounded-lg text-white flex items-center justify-center shrink-0 ${b.matchID ? "bg-match" : "bg-brand-primary"}`}><Icon size={17} /></div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-slate-800 truncate">{b.matchID ? <><span className="text-match">{b.matchTitle}</span> <span className="font-normal text-slate-400">· {b.facility}</span></> : b.facility}</p>
                        <p className="text-sm text-slate-500 flex items-center gap-3">
                          <span className="flex items-center gap-1"><Clock size={13} /> {b.time} – {b.endTime}</span>
                          <span className="hidden sm:flex items-center gap-1"><MapPin size={13} /> {b.location}</span>
                        </p>
                      </div>
                      {b.matchID ? (
                        <Link to={`/user/matches/${b.matchID}`}><KindTag kind="match" label={t("Match")} /></Link>
                      ) : b.inProgress ? <StatusBadge status="In Progress" /> : <StatusBadge status="Confirmed" />}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          {/* Court time chart + sport mix */}
          <div className="grid md:grid-cols-5 gap-6">
            <Panel title={t("Court Time")} icon={Activity} className="md:col-span-3">
              <p className="text-sm text-slate-500 -mt-1 mb-3">{t("Hours played per month, last 6 months")}</p>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthly} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 12 }} />
                    <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick-muted)", fontSize: 12 }} />
                    <Tooltip cursor={{ fill: "rgba(220,31,38,.06)" }}
                      contentStyle={{ borderRadius: 12, border: "1px solid var(--chart-tooltip-border)", background: "var(--chart-tooltip-bg)", color: "var(--chart-tooltip-text)", boxShadow: "0 8px 24px -12px rgba(0,0,0,.2)" }}
                      formatter={(v: number, _n, p: any) => [`${v} ${t("h")} · ${tn(p.payload.sessions, "{n} session", "{n} sessions")}`, t("Played")]} />
                    <Bar dataKey="hours" fill="#DC1F26" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title={t("Your Sports")} icon={Zap} className="md:col-span-2">
              {sportMix.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">{t("Play a session to see your mix.")}</p>
              ) : (
                <ul className="space-y-4">
                  {sportMix.map((s) => {
                    const Icon = sportIcon(s.sport);
                    return (
                      <li key={s.sport}>
                        <div className="flex items-center justify-between text-sm mb-1.5">
                          <span className="flex items-center gap-2 font-semibold text-slate-700"><Icon size={15} className="text-brand-primary" /> {t(s.sport)}</span>
                          <span className="text-slate-500">{s.hours} {t("h")} · {tn(s.sessions, "{n} booking", "{n} bookings")}</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div className="h-full rounded-full bg-brand-dark" style={{ width: `${(s.hours / maxSport) * 100}%` }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          {/* Tier */}
          <section className="rounded-2xl bg-gradient-to-br from-brand-primary to-brand-red-dark text-white p-5 shadow-lg shadow-brand-primary/20 relative overflow-hidden">
            <Star className="absolute -right-6 -top-6 opacity-10" size={140} />
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/70">{t("Member tier")}</p>
            <p className="font-display text-4xl font-bold uppercase italic">{t(user.tier)}</p>
            {user.nextTier ? (
              <>
                <div className="mt-4 h-2.5 rounded-full bg-black/25 overflow-hidden"><div className="h-full bg-white rounded-full" style={{ width: `${user.tierProgress}%` }} /></div>
                <p className="text-sm text-white/85 mt-2">{tr("{n} more points to {tier}", { n: user.pointsToNextTier.toLocaleString(), tier: <strong>{t(user.nextTier)}</strong> })}</p>
              </>
            ) : <p className="text-sm text-white/85 mt-2">{t("Top tier reached. Legend status!")}</p>}
            <p className="text-xs text-white/60 mt-1">{t("Earn 1 point for every RM 1 you spend.")}</p>
          </section>

          {/* Courts now */}
          <Panel title={t("Courts")} icon={MapPin} action={<span className="text-xs font-semibold text-slate-500">{courts.label} · {courts.hour}</span>}>
            <ul className="space-y-3">
              {courts.sports.map((s) => {
                const Icon = sportIcon(s.sport);
                return (
                  <li key={s.sport} className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-brand-cream text-brand-dark flex items-center justify-center"><Icon size={18} /></div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-slate-800">{t(s.sport)}</p>
                        <p className="text-sm"><span className="font-display text-lg font-bold text-brand-dark">{s.available}</span><span className="text-slate-400"> / {t("{n} free", { n: s.total })}</span></p>
                      </div>
                      <div className="flex gap-0.5 mt-1">
                        {Array.from({ length: s.total }).map((_, i) => (
                          <span key={i} className={`h-1.5 flex-1 rounded-full ${i < s.available ? "bg-brand-dark" : i < s.available + s.inUse ? "bg-brand-primary" : "bg-amber-400"}`} />
                        ))}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="flex gap-4 mt-4 text-xs text-slate-500">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-brand-dark" /> {t("Free")}</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-brand-primary" /> {t("In use")}</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" /> {t("Maintenance")}</span>
            </div>
          </Panel>

          {/* My matches */}
          <Panel title={t("My Matches")} icon={Users} bodyClassName="p-3" className="border-t-4 border-t-match"
            action={<Link to="/user/matches/create" className="text-sm font-semibold text-match flex items-center gap-1"><Plus size={14} /> {t("Host")}</Link>}>
            {myMatches.length === 0 ? (
              <div className="text-center py-5 text-sm text-slate-500">
                {t("Not in any match.")}{" "}
                <Link to="/user/matches" className="font-semibold text-match">{stats.openMatches > 0 ? t("{n} open now →", { n: stats.openMatches }) : t("Browse lobby →")}</Link>
              </div>
            ) : myMatches.map((m) => {
              const Icon = sportIcon(m.sport);
              return (
                <Link key={m.id} to={`/user/matches/${m.id}`} className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-match-soft/50">
                  <div className="w-9 h-9 rounded-lg bg-match-soft text-match flex items-center justify-center shrink-0"><Icon size={17} /></div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-800 truncate">{m.title}{m.isHost && <span className="ml-1.5 text-[10px] font-bold uppercase text-match">{t("Host")}</span>}</p>
                    <p className="text-xs text-slate-500">{t(m.sport)} · {m.date} · {m.time} · {t("{joined}/{total} players", { joined: m.joined, total: m.total })}</p>
                  </div>
                  <StatusBadge status={m.status} />
                </Link>
              );
            })}
          </Panel>

          {/* Activity */}
          <Panel title={t("Recent Activity")} icon={Bell} bodyClassName="p-3"
            action={<Link to="/user/notifications" className="text-sm font-semibold text-brand-primary">{t("View all")}</Link>}>
            {activity.length === 0 ? <p className="text-center py-5 text-sm text-slate-500">{t("No activity yet.")}</p> : (
              <ol className="relative">
                {activity.map((a, i) => {
                  const Icon = FEED_ICON[a.type] ?? Ticket;
                  return (
                    <li key={a.id} className="relative flex gap-3 p-2">
                      {i < activity.length - 1 && <span className="absolute left-[1.45rem] top-10 bottom-0 w-px bg-slate-200" />}
                      <div className={`w-7 h-7 rounded-full text-white flex items-center justify-center shrink-0 z-10 ${a.type === "match" ? "bg-match" : a.type === "booking" ? "bg-brand-primary" : "bg-brand-dark"}`}><Icon size={13} /></div>
                      <Link to={a.link} className="min-w-0 hover:opacity-80">
                        <p className="text-sm font-semibold text-slate-800">{a.title}</p>
                        <p className="text-xs text-slate-500 line-clamp-2">{a.message}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">{timeAgo(a.at)}</p>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
