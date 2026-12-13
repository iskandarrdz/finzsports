import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Users, CalendarCheck, Wallet, Activity, ArrowUpRight, ArrowDownRight, Ticket, Wrench, Clock, ScanLine, ArrowRight, Minus } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { apiFetch } from "../../api";
import { t } from "../../i18n";
import { PageHeader, Panel, StatCard, StatusBadge, EmptyState, Spinner, money, sportIcon, titleCase, KindTag } from "../../components/brand";

type Row = { id: number; ref: string; member: string; facility: string; sport: string; date: string; time: string; amount: number; paymentStatus: string; bookingStatus: string; isMatch: boolean; createdAt: string };
type Overview = {
  stats: { members: number; newMembers: number; bookingsThisMonth: number; bookingsLastMonth: number; revenueThisMonth: number; revenueLastMonth: number; revenueTotal: number; pendingPayments: number; activeMatches: number; vouchersToCollect: number; courts: number; courtsMaintenance: number };
  monthly: { month: string; revenue: number; bookings: number }[];
  bySport: { sport: string; bookings: number; revenue: number }[];
  today: { date: string; bookings: Row[] };
  recent: Row[];
};

function Trend({ now, before }: { now: number; before: number }) {
  if (before === 0 && now === 0) return <span className="flex items-center gap-1"><Minus size={14} /> {t("No change")}</span>;
  if (before === 0) return <span className="flex items-center gap-1 text-brand-dark font-semibold"><ArrowUpRight size={14} /> {t("New this month")}</span>;
  const pct = Math.round(((now - before) / before) * 100);
  const up = pct >= 0;
  return (
    <span className={`flex items-center gap-1 font-semibold ${up ? "text-brand-dark" : "text-red-600"}`}>
      {up ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />} {t("{pct}% vs last month", { pct: `${up ? "+" : ""}${pct}` })}
    </span>
  );
}

// Chart colours come from CSS variables (styles/theme.css), so they follow day / night mode
const tooltipStyle = { borderRadius: 12, border: "1px solid var(--chart-tooltip-border)", background: "var(--chart-tooltip-bg)", color: "var(--chart-tooltip-text)", boxShadow: "0 8px 24px -12px rgba(0,0,0,.2)" };

export default function AdminDashboard() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/admin/overview").then((r) => r.json())
      .then((d) => (d.success ? setData(d) : setError(d.message || t("Could not load overview."))))
      .catch(() => setError(t("Failed to connect to the server.")));
  }, []);

  if (error) return <div className="p-4 rounded-xl bg-red-50 text-red-700 font-medium">{error}</div>;
  if (!data) return <Spinner label={t("Loading overview...")} />;
  const { stats, monthly, bySport, today, recent } = data;
  const maxRevenue = Math.max(1, ...bySport.map((s) => s.revenue));

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t("Live from the database")} title={t("Overview")} subtitle={t("Bookings, revenue and activity at Pura Kencana Clubhouse.")}
        actions={<Link to="/admin/dashboard/vouchers" className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-red-dark text-white font-semibold shadow-md shadow-brand-primary/25"><ScanLine size={16} /> {t("Voucher Counter")}</Link>} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard tone="dark" label={t("Revenue this month")} icon={Wallet} value={<span className="text-3xl">{money(stats.revenueThisMonth)}</span>}
          hint={<Trend now={stats.revenueThisMonth} before={stats.revenueLastMonth} />} />
        <StatCard label={t("Bookings this month")} icon={CalendarCheck} value={stats.bookingsThisMonth} hint={<Trend now={stats.bookingsThisMonth} before={stats.bookingsLastMonth} />} />
        <StatCard label={t("Members")} icon={Users} value={stats.members} hint={t("{n} joined this month", { n: stats.newMembers })} />
        <StatCard label={t("Active matches")} icon={Activity} value={stats.activeMatches} hint={t("Upcoming or in progress")} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: t("Vouchers to collect"), value: stats.vouchersToCollect, icon: Ticket, to: "/admin/dashboard/vouchers" },
          { label: t("Awaiting payment"), value: stats.pendingPayments, icon: Clock, to: "/admin/dashboard/bookings" },
          { label: t("Courts in maintenance"), value: `${stats.courtsMaintenance} / ${stats.courts}`, icon: Wrench, to: "/admin/dashboard/facilities" },
        ].map((s) => (
          <Link key={s.label} to={s.to} className="flex items-center gap-4 bg-white rounded-2xl border border-slate-200/80 p-4 hover:border-brand-primary/40 hover:shadow-md transition">
            <div className="w-11 h-11 rounded-xl bg-brand-cream text-brand-primary flex items-center justify-center"><s.icon size={20} /></div>
            <div className="flex-1">
              <p className="font-display text-2xl font-bold text-brand-dark leading-none">{s.value}</p>
              <p className="text-sm text-slate-500">{s.label}</p>
            </div>
            <ArrowRight size={16} className="text-slate-300" />
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Panel title={t("Revenue")} icon={Wallet} action={<span className="text-sm text-slate-500">{t("All-time {amount}", { amount: money(stats.revenueTotal) })}</span>}>
          <p className="text-sm text-slate-500 -mt-1 mb-3">{t("Paid bookings by session month (RM)")}</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick-muted)", fontSize: 12 }} />
                <Tooltip cursor={{ fill: "rgba(220,31,38,.06)" }} contentStyle={tooltipStyle} formatter={(v: number) => [money(v), t("Revenue")]} />
                <Bar dataKey="revenue" fill="#DC1F26" radius={[4, 4, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title={t("Bookings")} icon={CalendarCheck}>
          <p className="text-sm text-slate-500 -mt-1 mb-3">{t("Paid court bookings per month")}</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick)", fontSize: 12 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-tick-muted)", fontSize: 12 }} />
                <Tooltip cursor={{ fill: "rgba(128,128,140,.08)" }} contentStyle={tooltipStyle} formatter={(v: number) => [v, t("Bookings")]} />
                <Bar dataKey="bookings" fill="var(--chart-ink)" radius={[4, 4, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Panel title={`${t("Today")} · ${today.date}`} icon={Clock} className="lg:col-span-2" bodyClassName=""
          action={<Link to="/admin/dashboard/bookings" className="text-sm font-semibold text-brand-primary">{t("All bookings →")}</Link>}>
          {today.bookings.length === 0 ? <EmptyState icon={CalendarCheck} title={t("No bookings on today's schedule")} /> : (
            <ul className="divide-y divide-slate-100">
              {today.bookings.map((b) => {
                const Icon = sportIcon(b.sport);
                return (
                  <li key={b.id} className="flex items-center gap-4 px-5 py-3">
                    <span className="font-display text-lg font-bold text-brand-dark w-28 shrink-0">{b.time}</span>
                    <div className="w-9 h-9 rounded-lg bg-brand-dark text-white flex items-center justify-center shrink-0"><Icon size={16} /></div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-slate-800 truncate">{b.facility}{b.isMatch && <KindTag kind="match" label={t("Match")} className="ml-2" />}</p>
                      <p className="text-sm text-slate-500 truncate">{titleCase(b.member)}</p>
                    </div>
                    <StatusBadge status={b.bookingStatus} />
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title={t("Revenue by Sport")} icon={Activity}>
          {bySport.length === 0 ? <p className="text-sm text-slate-500 text-center py-6">{t("No paid bookings yet.")}</p> : (
            <ul className="space-y-4">
              {bySport.map((s) => {
                const Icon = sportIcon(s.sport);
                return (
                  <li key={s.sport}>
                    <div className="flex justify-between text-sm mb-1.5">
                      <span className="flex items-center gap-2 font-semibold text-slate-700"><Icon size={15} className="text-brand-primary" /> {t(s.sport)}</span>
                      <span className="text-slate-600 font-medium">{money(s.revenue)} <span className="text-slate-400">· {s.bookings}</span></span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full bg-brand-primary" style={{ width: `${(s.revenue / maxRevenue) * 100}%` }} /></div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title={t("Latest Bookings")} icon={CalendarCheck} bodyClassName="overflow-x-auto">
        <table className="w-full text-sm min-w-[720px]">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-slate-500 bg-slate-50">
              <th className="px-5 py-3 font-semibold">{t("Ref")}</th><th className="px-5 py-3 font-semibold">{t("Member")}</th><th className="px-5 py-3 font-semibold">{t("Court")}</th>
              <th className="px-5 py-3 font-semibold">{t("Session")}</th><th className="px-5 py-3 font-semibold text-right">{t("Amount")}</th><th className="px-5 py-3 font-semibold">{t("Status")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {recent.map((b) => (
              <tr key={b.id} className="hover:bg-slate-50/70">
                <td className="px-5 py-3 font-mono text-xs text-slate-500">{b.ref}</td>
                <td className="px-5 py-3 font-medium text-slate-800">{titleCase(b.member)}</td>
                <td className="px-5 py-3 text-slate-600">{b.facility}</td>
                <td className="px-5 py-3 text-slate-600">{b.date} · {b.time}</td>
                <td className="px-5 py-3 text-right font-semibold">{money(b.amount)}</td>
                <td className="px-5 py-3"><StatusBadge status={b.paymentStatus === "Paid" ? b.bookingStatus : b.paymentStatus} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
