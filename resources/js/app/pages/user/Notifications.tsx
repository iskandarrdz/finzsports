import { useState } from "react";
import { Link } from "react-router";
import { Bell, CalendarCheck, CreditCard, Users, Gift, Clock, CheckCheck, ChevronRight } from "lucide-react";
import { PageHeader, Panel, EmptyState, Spinner, timeAgo, btn } from "../../components/brand";
import { t, tn } from "../../i18n";
import { useNotifications, isRead, markRead, markAllRead, type FeedItem } from "../../notifications";

const TYPES: { key: "all" | FeedItem["type"]; label: string; icon: typeof Bell }[] = [
  { key: "all", label: "All", icon: Bell },
  { key: "booking", label: "Bookings", icon: CalendarCheck },
  { key: "reminder", label: "Reminders", icon: Clock },
  { key: "payment", label: "Payments", icon: CreditCard },
  { key: "match", label: "Matches", icon: Users },
  { key: "rewards", label: "Rewards", icon: Gift },
];
const ICON = Object.fromEntries(TYPES.map((type) => [type.key, type.icon])) as Record<string, typeof Bell>;
const TONE: Record<string, string> = {
  booking: "bg-brand-primary text-white",
  reminder: "bg-amber-500 text-white",
  payment: "bg-brand-dark text-white",
  match: "bg-match text-white",
  rewards: "bg-violet-600 text-white",
};

export default function Notifications() {
  const { items, loading, unread } = useNotifications();
  const [filter, setFilter] = useState<(typeof TYPES)[number]["key"]>("all");

  const shown = items.filter((n) => filter === "all" || n.type === filter);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("Inbox")}
        title={t("Notifications")}
        subtitle={unread > 0 ? tn(unread, "You have {n} unread notification.", "You have {n} unread notifications.") : t("You're all caught up.")}
        actions={unread > 0 && <button onClick={markAllRead} className={btn.ghost}><CheckCheck size={16} /> {t("Mark all as read")}</button>}
      />

      <div className="flex gap-2 overflow-x-auto pb-1">
        {TYPES.map((type) => {
          const count = type.key === "all" ? items.length : items.filter((i) => i.type === type.key).length;
          return (
            <button key={type.key} onClick={() => setFilter(type.key)}
              className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition-colors ${
                filter === type.key ? "bg-brand-dark text-white" : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300"}`}>
              <type.icon size={15} /> {t(type.label)}
              <span className={`text-xs px-1.5 rounded-full ${filter === type.key ? "bg-white/20" : "bg-slate-100"}`}>{count}</span>
            </button>
          );
        })}
      </div>

      <Panel bodyClassName="">
        {loading ? <Spinner /> : shown.length === 0 ? (
          <EmptyState icon={Bell} title={t("No notifications here")}>{t("Bookings, payments, matches and rewards will show up here.")}</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map((n) => {
              const Icon = ICON[n.type] ?? Bell;
              const read = isRead(n);
              return (
                <li key={n.id}>
                  <Link to={n.link} onClick={() => markRead(n.id)}
                    className={`group flex items-start gap-4 px-5 py-4 transition-colors hover:bg-slate-50 ${read ? "" : "bg-brand-primary/[0.03]"}`}>
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${TONE[n.type] ?? "bg-slate-200"}`}><Icon size={18} /></div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className={`text-sm ${read ? "font-medium text-slate-700" : "font-bold text-brand-dark"}`}>{n.title}</p>
                        {!read && <span className="w-2 h-2 rounded-full bg-brand-primary" />}
                      </div>
                      <p className="text-sm text-slate-500 mt-0.5">{n.message}</p>
                      <p className="text-xs text-slate-400 mt-1">{timeAgo(n.at)}</p>
                    </div>
                    <ChevronRight size={18} className="text-slate-300 group-hover:text-brand-primary self-center" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
