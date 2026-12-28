import { useState, useEffect } from "react";
import { Navigate, Outlet, NavLink, useNavigate, useLocation } from "react-router";
import { LayoutDashboard, Users, Building2, CalendarCheck, CalendarRange, ScanLine, LogOut, ShieldCheck, Menu, X, Tags, BarChart3 } from "lucide-react";
import { t, locale } from "../i18n";
import { apiFetch } from "../api";
import { useConfirm } from "../components/ConfirmDialog";
import { Logo, Avatar, titleCase, useCurrentUser } from "../components/brand";
import { LanguageToggle } from "../components/LanguageToggle";
import { ThemeToggle } from "../components/ThemeToggle";
import { IdleLogout } from "../components/IdleLogout";
import { endSession } from "../session";

const NAV = [
  { name: "Overview", path: "/admin/dashboard", icon: LayoutDashboard },
  { name: "Schedule", path: "/admin/dashboard/schedule", icon: CalendarRange },
  { name: "Bookings", path: "/admin/dashboard/bookings", icon: CalendarCheck },
  { name: "Reports", path: "/admin/dashboard/reports", icon: BarChart3 },
  { name: "Voucher Counter", path: "/admin/dashboard/vouchers", icon: ScanLine },
  { name: "Facilities", path: "/admin/dashboard/facilities", icon: Building2 },
  { name: "Pricing", path: "/admin/dashboard/pricing", icon: Tags },
  { name: "Members", path: "/admin/dashboard/users", icon: Users },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [confirm, confirmDialog] = useConfirm(); // hooks must run before the redirect below
  const [open, setOpen] = useState(false);
  const staff = useCurrentUser();

  useEffect(() => setOpen(false), [location.pathname]);

  // Only signed-in staff (userRole Admin) may use the admin portal
  if (!localStorage.getItem("token") || staff?.userRole !== "Admin") {
    return <Navigate to="/" replace />; // the one login page; staff are sent here after signing in
  }

  const logout = async () => {
    if (!(await confirm({ title: t("Log out of the staff portal?"), confirmText: t("Log Out"), tone: "danger" }))) return;
    await apiFetch("/logout", { method: "POST" }).catch(() => {});
    endSession();
    navigate("/");
  };

  const current = [...NAV].reverse().find((n) => location.pathname.startsWith(n.path));

  return (
    <div className="flex h-dvh app-canvas overflow-hidden font-sans text-slate-900">
      {open && <div className="fixed inset-0 bg-black/60 z-40 lg:hidden" onClick={() => setOpen(false)} />}

      <aside className={`fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] h-dvh shrink-0 overflow-hidden bg-carbon sidebar-3d text-slate-300 flex flex-col transition-transform lg:relative lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="relative px-6 pt-4 pb-3 border-b border-white/10 shrink-0">
          <button className="lg:hidden absolute right-3 top-3 p-2 text-slate-400" onClick={() => setOpen(false)} aria-label={t("Close menu")}><X size={20} /></button>
          <Logo variant="light" className="h-14 mx-auto" />
          <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.25em] text-brand-primary">
            <ShieldCheck size={13} /> {t("Staff Portal")}
          </p>
        </div>

        {/* Fits most screens; scrolls on short ones (a phone on its side) */}
        <nav className="flex-1 min-h-0 overflow-y-auto py-4 px-3 space-y-1">
          {NAV.map((item) => (
            <NavLink key={item.name} to={item.path} end={item.path === "/admin/dashboard"}
              className={({ isActive }) => `relative flex items-center gap-3 px-2.5 py-1.5 rounded-xl text-sm font-medium transition-all ${isActive ? "nav-active-3d text-white" : "text-slate-400 hover:bg-white/5 hover:text-white hover:translate-x-0.5"}`}>
              {({ isActive }) => (
                <>
                  <span className={`absolute left-0 top-2 bottom-2 w-1 rounded-r bg-brand-primary ${isActive ? "opacity-100" : "opacity-0"}`} />
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${isActive ? "chip-3d bg-brand-primary text-white" : "bg-white/5"}`}><item.icon size={16} /></span>
                  {t(item.name)}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="px-4 py-3 border-t border-white/10 flex items-center gap-3 shrink-0">
          <Avatar name={staff.userFullName} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">{titleCase(staff.userFullName) || t("Staff")}</p>
            <p className="text-xs text-slate-400">{t("Administrator")}</p>
          </div>
          <button onClick={logout} title={t("Log out")} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-brand-primary"><LogOut size={18} /></button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="h-16 bg-white/80 backdrop-blur-xl header-3d flex items-center gap-2 sm:gap-3 px-3 sm:px-4 md:px-8 shrink-0 z-30">
          <button className="lg:hidden p-2 -ml-2 hover:bg-slate-100 rounded-lg" onClick={() => setOpen(true)} aria-label={t("Open menu")}><Menu size={22} /></button>
          <h1 className="min-w-0 truncate font-display text-xl sm:text-2xl font-bold uppercase italic text-brand-dark leading-tight">{current && t(current.name)}</h1>
          <span className="hidden md:block ml-auto text-sm text-slate-500">
            {new Date().toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </span>
          <div className="ml-auto md:ml-0 flex items-center gap-1 sm:gap-2">
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </header>
        <main className="flex-1 overflow-auto">
          <div key={location.pathname} className="max-w-7xl mx-auto p-4 md:p-8 page-in"><Outlet /></div>
        </main>
      </div>
      {confirmDialog}
      <IdleLogout />
    </div>
  );
}
