import { Navigate, Outlet, NavLink, Link, useNavigate, useLocation } from "react-router";
import {
  LayoutDashboard,
  CalendarDays,
  ListOrdered,
  Users,
  Gift,
  UserCircle,
  LogOut,
  Bell,
  Menu,
  X,
  Plus,
  Star,
  MailWarning,
  Sparkles,
} from "lucide-react";
import { t, tr } from "../i18n";
import { ASSISTANT_ON } from "../features";
import { isUnverified, needsVerifiedEmail, VERIFY_PAGE } from "../verification";
import { LanguageToggle } from "../components/LanguageToggle";
import { ThemeToggle } from "../components/ThemeToggle";
import { useEffect, useState } from "react";
import { apiFetch } from "../api";
import { useConfirm } from "../components/ConfirmDialog";
import { Logo, Avatar, useCurrentUser, saveUser, titleCase } from "../components/brand";
import { useNotifications } from "../notifications";
import { IdleLogout } from "../components/IdleLogout";
import { endSession } from "../session";

const NAV = [
  { name: "Dashboard", path: "/user/dashboard", icon: LayoutDashboard },
  { name: "Book a Court", path: "/user/booking", icon: CalendarDays },
  { name: "My Bookings", path: "/user/my-bookings", icon: ListOrdered },
  { name: "Match Lobby", path: "/user/matches", icon: Users, match: true },
  { name: "Rewards", path: "/user/rewards", icon: Gift },
  { name: "Notifications", path: "/user/notifications", icon: Bell },
  { name: "My Profile", path: "/user/profile", icon: UserCircle },
];

export default function UserLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirm, confirmDialog] = useConfirm();
  const user = useCurrentUser();
  const { unread } = useNotifications();

  // Keep the stored user (points, name...) fresh from the database
  useEffect(() => {
    if (!localStorage.getItem("token")) return;
    apiFetch("/me").then((r) => r.json()).then((d) => d.success && d.user && saveUser(d.user)).catch(() => {});
  }, [location.pathname]);

  useEffect(() => setMobileMenuOpen(false), [location.pathname]);

  if (!localStorage.getItem("token")) return <Navigate to="/" replace />;

  // Booking and payment pages need a verified email: send the member to the pending page first
  const unverified = isUnverified(user);
  if (unverified && needsVerifiedEmail(location.pathname)) {
    return <Navigate to={`${VERIFY_PAGE}?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }

  const logout = async () => {
    if (!(await confirm({ title: t("Log out?"), message: <p>{t("You'll need to sign in again to book or join matches.")}</p>, confirmText: t("Log Out"), tone: "danger" }))) return;
    await apiFetch("/logout", { method: "POST" }).catch(() => {});
    endSession();
    navigate("/");
  };

  const current = NAV.find((n) => location.pathname.startsWith(n.path)) ?? (location.pathname === VERIFY_PAGE ? { name: "Verify Email" } : location.pathname === "/user/assistant" ? { name: "Assistant" } : undefined);

  return (
    <div className="flex h-dvh app-canvas overflow-hidden font-sans text-slate-900">
      {mobileMenuOpen && <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden" onClick={() => setMobileMenuOpen(false)} />}

      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] h-dvh shrink-0 overflow-hidden bg-carbon sidebar-3d text-slate-300 flex flex-col transform transition-transform duration-300 lg:relative lg:translate-x-0 ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="relative px-6 pt-4 pb-3 border-b border-white/10 shrink-0">
          <button className="lg:hidden absolute right-3 top-3 p-2 text-slate-400 hover:text-white" onClick={() => setMobileMenuOpen(false)} aria-label={t("Close menu")}>
            <X size={20} />
          </button>
          <Link to="/user/dashboard"><Logo variant="light" className="h-16 mx-auto" /></Link>
        </div>

        <div className="px-4 pt-4 shrink-0">
          <Link to="/user/booking" className="btn-3d flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-brand-primary hover:bg-brand-red-dark text-white font-display text-lg font-bold uppercase italic tracking-wide">
            <Plus size={18} strokeWidth={3} /> {t("Book Now")}
          </Link>
        </div>

        {/* Fits most screens; scrolls on short ones (a phone on its side) */}
        <nav className="flex-1 min-h-0 overflow-y-auto py-4 px-3 space-y-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.name}
                to={item.path}
                className={({ isActive }) =>
                  `group relative flex items-center gap-3 px-2.5 py-1.5 rounded-xl text-sm font-medium transition-all ${
                    isActive ? `nav-active-3d ${"match" in item ? "nav-active-3d-match" : ""} text-white` : "text-slate-400 hover:bg-white/5 hover:text-white hover:translate-x-0.5"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`absolute left-0 top-2 bottom-2 w-1 rounded-r ${"match" in item ? "bg-match" : "bg-brand-primary"} transition-opacity ${isActive ? "opacity-100" : "opacity-0"}`} />
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${isActive ? `chip-3d text-white ${"match" in item ? "bg-match" : "bg-brand-primary"}` : "bg-white/5"}`}>
                      <Icon size={16} className={!isActive && "match" in item ? "text-match" : ""} />
                    </span>
                    {t(item.name)}
                    {item.path === "/user/notifications" && unread > 0 && (
                      <span className="ml-auto min-w-5 h-5 px-1.5 rounded-full bg-brand-primary text-white text-[11px] font-bold flex items-center justify-center">{unread > 9 ? "9+" : unread}</span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="px-4 py-3 border-t border-white/10 shrink-0">
          <div className="flex items-center gap-3 rounded-xl">
            <Avatar name={user?.userFullName} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white truncate">{titleCase(user?.userFullName) || t("Member")}</p>
              <p className="text-xs text-slate-400 truncate">@{user?.username}</p>
            </div>
            <button onClick={logout} title={t("Log out")} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-brand-primary transition-colors">
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="h-16 bg-white/80 backdrop-blur-xl header-3d flex items-center justify-between gap-2 px-3 sm:px-4 md:px-8 shrink-0 z-30">
          <div className="flex items-center gap-1 sm:gap-3 min-w-0">
            <button className="lg:hidden shrink-0 p-2 -ml-2 text-brand-dark hover:bg-slate-100 rounded-lg" onClick={() => setMobileMenuOpen(true)} aria-label={t("Open menu")}>
              <Menu size={22} />
            </button>
            <Logo className="h-8 sm:h-9 shrink-0 lg:hidden" />
            <h1 className="hidden lg:block font-display text-2xl font-bold uppercase italic text-brand-dark leading-tight">{current ? t(current.name) : "FINZ Sports"}</h1>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-2 md:gap-3 shrink-0">
            {ASSISTANT_ON && (
              <Link to="/user/assistant" className="btn-3d flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-full bg-brand-primary hover:bg-brand-red-dark text-white text-sm font-semibold" aria-label={t("Assistant")}>
                <Sparkles size={16} />
                <span className="hidden sm:inline">{t("Assistant")}</span>
              </Link>
            )}
            <LanguageToggle />
            <ThemeToggle />
            <Link to="/user/rewards" className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-dark text-white text-sm font-semibold hover:bg-black chip-3d">
              <Star size={14} className="text-amber-400 fill-amber-400" />
              {t("{n} pts", { n: (user?.rewardPoints ?? 0).toLocaleString() })}
            </Link>
            <Link to="/user/notifications" className="relative p-2 rounded-full text-slate-600 hover:bg-slate-100 hover:text-brand-dark" aria-label={t("Notifications")}>
              <Bell size={20} />
              {unread > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-brand-primary text-white text-[10px] font-bold flex items-center justify-center border-2 border-white">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
            <Link to="/user/profile" className="hidden sm:flex items-center gap-2 pl-2 md:pl-3 md:border-l border-slate-200">
              <Avatar name={user?.userFullName} size="sm" />
              <span className="hidden xl:block text-sm font-semibold text-slate-700 max-w-[160px] truncate">{titleCase(user?.userFullName).split(" ").slice(0, 2).join(" ")}</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 overflow-auto">
          {unverified && location.pathname !== VERIFY_PAGE && (
            <div className="bg-brand-dark text-white">
              <div className="max-w-7xl mx-auto px-4 md:px-8 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <MailWarning size={17} className="text-brand-primary shrink-0" />
                <span className="flex-1 min-w-0">{tr("Verify {email} to book courts and pay online.", { email: <b className="break-all">{user?.userEmail}</b> })}</span>
                <Link to={VERIFY_PAGE} className="font-semibold text-white underline decoration-brand-primary decoration-2 underline-offset-4 hover:text-brand-primary">{t("Verify now")}</Link>
              </div>
            </div>
          )}
          <div key={location.pathname} className="max-w-7xl mx-auto p-4 md:p-8 page-in">
            <Outlet />
          </div>
        </main>
      </div>
      {confirmDialog}
      <IdleLogout />
    </div>
  );
}
