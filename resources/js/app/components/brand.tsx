import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { useTheme } from "../theme";
import { t, locale } from "../i18n";
import { Feather, Goal, CircleDot, Trophy, CalendarCheck, CalendarDays, Users, CheckCircle2, AlertCircle, Info, type LucideIcon } from "lucide-react";

/* ------------------------------------------------------------------ */
/* Logo                                                                */
/* ------------------------------------------------------------------ */

/** FINZ Sports logo (transparent PNG). Use variant "light" on dark backgrounds; night mode always uses the light one. */
export function Logo({ variant = "dark", className = "h-12" }: { variant?: "dark" | "light"; className?: string }) {
  const [theme] = useTheme();
  const light = variant === "light" || theme === "dark";
  return (
    <img
      src={light ? "/images/finz-logo-light.png" : "/images/finz-logo.png"}
      alt="FINZ Sports – Pura Kencana Clubhouse"
      className={`w-auto object-contain select-none ${className}`}
      draggable={false}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Current user (localStorage, kept in sync across the app)            */
/* ------------------------------------------------------------------ */

export type SessionUser = {
  userID: number;
  userFullName: string;
  username: string;
  userEmail: string;
  userPhone: string | null;
  residentUnit?: string | null;
  userRole?: string;
  rewardPoints?: number;
  dateAdded?: string;
  emailVerified?: boolean;            // booking + payment need a verified email
  verificationSentAt?: string | null; // last verification email (resend cooldown)
  sportLevels?: Record<string, string | null>; // favourite sports, each with the member's level
  emailNewMatches?: boolean | null;   // email about new matches that fit (unset = off)
};

const USER_EVENT = "finz:user";

export function readUser(): SessionUser | null {
  try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; }
}

/** Save the signed-in user and notify every component using useCurrentUser(). */
export function saveUser(user: SessionUser) {
  localStorage.setItem("user", JSON.stringify(user));
  window.dispatchEvent(new Event(USER_EVENT));
}

export function useCurrentUser(): SessionUser | null {
  const [user, setUser] = useState(readUser);
  useEffect(() => {
    const sync = () => setUser(readUser());
    window.addEventListener(USER_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(USER_EVENT, sync); window.removeEventListener("storage", sync); };
  }, []);
  return user;
}

export const initials = (name?: string | null) =>
  (name || "?").trim().split(/\s+/).filter((w) => !/^(bin|binti|bt|b\.|a\/l|a\/p)$/i.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

/** "ISKANDAR DZULKARNAIN BIN ABDULLAH" -> "Iskandar Dzulkarnain Bin Abdullah" */
export const titleCase = (s?: string | null) => (s || "").toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase());

export const firstName = (s?: string | null) => titleCase(s).split(" ")[0] || t("Player");

export function Avatar({ name, size = "md", className = "" }: { name?: string | null; size?: "sm" | "md" | "lg" | "xl"; className?: string }) {
  const sizes = { sm: "w-8 h-8 text-xs", md: "w-10 h-10 text-sm", lg: "w-16 h-16 text-xl", xl: "w-28 h-28 text-4xl" };
  return (
    <div className={`${sizes[size]} shrink-0 rounded-full bg-gradient-to-br from-brand-primary to-brand-red-dark text-white font-display font-bold flex items-center justify-center chip-3d ${className}`}>
      {initials(name)}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sports                                                              */
/* ------------------------------------------------------------------ */

export const SPORT_ICON: Record<string, LucideIcon> = { Badminton: Feather, Futsal: Goal, Pickleball: CircleDot };
export const sportIcon = (sport?: string) => SPORT_ICON[sport || ""] ?? Trophy;

/* ------------------------------------------------------------------ */
/* Layout pieces                                                       */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Court booking vs social match: each has its own colour everywhere    */
/*   court = FINZ red, match = blue                                    */
/* ------------------------------------------------------------------ */

export type Kind = "court" | "match";

export const KIND = {
  court: {
    label: "Court Booking", icon: CalendarCheck,
    text: "text-brand-primary", bg: "bg-brand-primary", soft: "bg-brand-primary/10", ring: "ring-brand-primary/25", border: "border-brand-primary",
    hero: "bg-speed", button: "bg-brand-primary hover:bg-brand-red-dark shadow-brand-primary/25", chart: "#DC1F26",
  },
  match: {
    label: "Social Match", icon: Users,
    text: "text-match", bg: "bg-match", soft: "bg-match-soft", ring: "ring-match/25", border: "border-match",
    hero: "bg-speed-match", button: "bg-match hover:bg-match-dark shadow-match/25", chart: "#2563EB",
  },
} as const;

/** Small chip that says whether something is a court booking or a social match. */
export function KindTag({ kind, label, solid = false, className = "" }: { kind: Kind; label?: string; solid?: boolean; className?: string }) {
  const k = KIND[kind];
  const Icon = k.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide whitespace-nowrap ${
      solid ? `${k.bg} text-white` : `${k.soft} ${k.text} ring-1 ring-inset ${k.ring}`
    } ${className}`}>
      <Icon size={12} /> {label ?? t(k.label)}
    </span>
  );
}

/** Inline success / error / info message. */
export function Notice({ tone, children, className = "" }: { tone: "success" | "error" | "info"; children: ReactNode; className?: string }) {
  const styles = {
    success: "bg-white border-brand-dark/15 text-brand-dark border-l-4 border-l-brand-dark",
    error: "bg-red-50 border-red-200 text-red-700 border-l-4 border-l-red-600",
    info: "bg-amber-50 border-amber-200 text-amber-900 border-l-4 border-l-amber-500",
  };
  const Icon = tone === "success" ? CheckCircle2 : tone === "error" ? AlertCircle : Info;
  return (
    <div className={`p-3 rounded-xl border text-sm font-medium flex items-start gap-2 ${styles[tone]} ${className}`}>
      <Icon size={17} className={`shrink-0 mt-0.5 ${tone === "success" ? "text-brand-primary" : ""}`} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions, tone = "court" }: { eyebrow?: string; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; tone?: Kind }) {
  const k = KIND[tone];
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div className="flex items-stretch gap-3">
        <span aria-hidden className={`w-1.5 shrink-0 rounded-sm -skew-x-12 chip-3d ${k.bg}`} />
        <div>
          {eyebrow && <p className={`text-[11px] font-bold uppercase tracking-[0.2em] ${k.text}`}>{eyebrow}</p>}
          <h2 className="font-display text-3xl md:text-4xl font-bold uppercase italic tracking-tight text-brand-dark leading-none num-3d">{title}</h2>
          {subtitle && <p className="text-slate-500 mt-1.5 text-sm">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, icon: Icon, action, children, className = "", bodyClassName = "p-5" }: {
  title?: ReactNode; icon?: LucideIcon; action?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string;
}) {
  return (
    <section className={`surface-3d rounded-2xl overflow-hidden ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-100">
          <h3 className="flex items-center gap-2.5 font-display text-lg font-bold uppercase tracking-wide text-brand-dark">
            {Icon && <span className="w-8 h-8 shrink-0 rounded-lg bg-brand-primary text-white flex items-center justify-center chip-3d"><Icon size={16} /></span>}
            {title}
          </h3>
          {action}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function StatCard({ label, value, icon: Icon, hint, tone = "light" }: {
  label: string; value: ReactNode; icon: LucideIcon; hint?: ReactNode; tone?: "light" | "dark" | "red";
}) {
  const tones = {
    light: "surface-3d text-brand-dark",
    dark: "bg-carbon hero-3d text-white",
    red: "bg-gradient-to-br from-brand-primary to-brand-red-dark hero-3d text-white",
  };
  const iconTone = tone === "light" ? "bg-brand-primary text-white" : "bg-white/15 text-white";
  return (
    <div className={`relative overflow-hidden rounded-2xl p-4 sm:p-5 min-w-0 lift-3d ${tones[tone]}`}>
      <div className="absolute -right-6 -bottom-8 opacity-[0.06] pointer-events-none"><Icon size={120} /></div>
      <div className="flex items-start justify-between gap-3">
        <p className={`text-xs font-bold uppercase tracking-wider ${tone === "light" ? "text-slate-500" : "text-white/70"}`}>{label}</p>
        <div className={`hidden sm:flex w-10 h-10 shrink-0 rounded-xl items-center justify-center chip-3d ${iconTone}`}><Icon size={18} /></div>
      </div>
      <p className={`font-display text-3xl sm:text-4xl font-bold mt-2 leading-none ${tone === "light" ? "num-3d" : "num-3d-light"}`}>{value}</p>
      {hint && <div className={`mt-3 text-sm ${tone === "light" ? "text-slate-500" : "text-white/75"}`}>{hint}</div>}
    </div>
  );
}

// Brand-only status colours (no green): dark = good, red = live / cancelled, amber = waiting, blue = social match
const BADGE: Record<string, string> = {
  Confirmed: "bg-brand-dark text-white ring-brand-dark",
  Paid: "bg-brand-dark text-white ring-brand-dark",
  Available: "bg-white text-brand-dark ring-brand-dark/25",
  Active: "bg-white text-brand-dark ring-brand-dark/25",
  Open: "bg-match-soft text-match ring-match/25",
  Full: "bg-match text-white ring-match",
  Completed: "bg-slate-100 text-slate-600 ring-slate-500/20",
  Claimed: "bg-slate-100 text-slate-600 ring-slate-500/20",
  Pending: "bg-amber-50 text-amber-700 ring-amber-600/20",
  "In Progress": "bg-brand-primary text-white ring-brand-primary",
  Maintenance: "bg-amber-50 text-amber-700 ring-amber-600/20",
  Cancelled: "bg-red-50 text-red-700 ring-red-600/20",
  Refunded: "bg-red-50 text-red-700 ring-red-600/20",
  Expired: "bg-red-50 text-red-700 ring-red-600/20",
  Admin: "bg-brand-primary text-white ring-brand-primary",
  User: "bg-slate-100 text-slate-700 ring-slate-500/20",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ring-1 ring-inset whitespace-nowrap ${BADGE[status] ?? "bg-slate-100 text-slate-600 ring-slate-500/20"}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
      {label ?? t(status)}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="text-center py-10 px-4">
      <div className="mx-auto w-16 h-16 rounded-2xl bg-slate-100 inset-3d flex items-center justify-center text-slate-400 mb-3"><Icon size={28} /></div>
      <p className="font-semibold text-slate-700">{title}</p>
      {children && <div className="text-sm text-slate-500 mt-1">{children}</div>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-slate-500">
      <span className="w-5 h-5 rounded-full border-2 border-brand-primary border-t-transparent animate-spin" />
      {label ?? t("Loading...")}
    </div>
  );
}

export const money = (n: number | string) => `RM ${Number(n || 0).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "2026-11-24T04:20:11+08:00" -> "5 min ago" / "Yesterday" / "Nov 20" */
export function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 0) return new Date(iso).toLocaleString(locale(), { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
  if (diff < 60) return t("Just now");
  if (diff < 3600) return t("{n} min ago", { n: Math.floor(diff / 60) });
  if (diff < 86400) return t("{n} h ago", { n: Math.floor(diff / 3600) });
  if (diff < 172800) return t("Yesterday");
  if (diff < 604800) return t("{n} days ago", { n: Math.floor(diff / 86400) });
  return new Date(iso).toLocaleDateString(locale(), { day: "2-digit", month: "short", year: "numeric" });
}

/** Shared button / input styles */
const BTN = "inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-semibold btn-3d disabled:opacity-60 disabled:cursor-not-allowed";
export const btn = {
  primary: `${BTN} bg-brand-primary hover:bg-brand-red-dark text-white`,
  match: `${BTN} btn-3d-match bg-match hover:bg-match-dark text-white`,
  dark: `${BTN} btn-3d-dark bg-brand-dark hover:bg-black text-white`,
  danger: `${BTN} btn-3d-danger bg-red-600 hover:bg-red-700 text-white`,
  ghost: `${BTN} btn-3d-light px-4 bg-white text-slate-700`,
  glass: `${BTN} btn-3d-glass text-white border border-white/20`,
};
export const inputCls = "w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-800 placeholder:text-slate-400 inset-shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/40 focus:border-brand-primary transition";

/**
 * Date box with our own calendar icon: not every browser draws one, so the built-in icon is hidden.
 * A click anywhere in the box opens the calendar. `wrap` sizes the box, `className` styles the input.
 */
export function DateInput({ wrap = "", className = inputCls, ...props }: ComponentProps<"input"> & { wrap?: string }) {
  return (
    <span className={`relative block ${wrap}`}>
      <input {...props} type="date"
        onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* older browsers open it themselves */ } }}
        className={`${className} !pl-10 min-h-[42px] appearance-none cursor-pointer [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-date-and-time-value]:text-left`} />
      <CalendarDays size={17} aria-hidden className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
    </span>
  );
}

/** Segmented control: recessed track with a raised active segment. */
export const seg = {
  track: "inline-flex max-w-full overflow-x-auto p-1 rounded-xl bg-slate-100 inset-3d",
  item: (on: boolean) => `shrink-0 px-3 sm:px-4 py-2 sm:py-1.5 rounded-lg text-sm font-semibold transition ${on ? "raised-3d bg-white text-brand-dark" : "text-slate-500 hover:text-slate-800"}`,
  itemMatch: (on: boolean) => `shrink-0 px-3 sm:px-4 py-2 sm:py-1.5 rounded-lg text-sm font-semibold transition ${on ? "chip-3d bg-match text-white" : "text-slate-500 hover:text-slate-800"}`,
};

/** Filter pill: raised when idle, solid dark when chosen. */
export const pill = (on: boolean) =>
  `shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition ${on ? "bg-brand-dark text-white chip-3d" : "raised-3d bg-white text-slate-600 hover:text-brand-dark"}`;

/** Recessed progress track and glossy fill. */
export function Meter({ pct, className = "bg-brand-primary", track = "h-2" }: { pct: number; className?: string; track?: string }) {
  return (
    <div className={`${track} rounded-full bg-slate-100 inset-3d overflow-hidden`}>
      <div className={`h-full rounded-full bar-3d ${className}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

/** Vertical gradient for recharts bars: <defs><BarGradient id="x" color="#DC1F26" /></defs>, then fill="url(#x)". */
export function BarGradient({ id, color }: { id: string; color: string }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={color} stopOpacity={1} />
      <stop offset="100%" stopColor={color} stopOpacity={0.55} />
    </linearGradient>
  );
}
/** Same input, with the blue focus ring used on social match screens. */
export const inputMatchCls = inputCls.replace("focus:ring-brand-primary/40 focus:border-brand-primary", "focus:ring-match/40 focus:border-match");
