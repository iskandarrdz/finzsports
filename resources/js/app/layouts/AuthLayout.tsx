import { Outlet } from "react-router";
import { CalendarDays, Users, Gift } from "lucide-react";
import { Logo } from "../components/brand";
import { ThemeToggle } from "../components/ThemeToggle";
import { t } from "../i18n";

/** Sign-in / register screens: brand panel on the left, form on the right. */
export default function AuthLayout() {
  return (
    <div className="min-h-screen grid lg:grid-cols-2 font-sans text-slate-900 bg-white">
      <aside className="hidden lg:flex relative overflow-hidden bg-speed text-white flex-col justify-between p-12">
        <Logo variant="light" className="h-40 self-start" />
        <div className="relative z-10 max-w-md">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-brand-primary">Pura Kencana Clubhouse</p>
          <h1 className="font-display text-6xl font-bold uppercase italic leading-[0.9] mt-3">
            {t("Book.")}<br />{t("Play.")}<br /><span className="text-brand-primary">{t("Win.")}</span>
          </h1>
          <p className="text-white/70 mt-5 text-lg">{t("Badminton, futsal and pickleball courts — open 08:00 to 02:00, every day.")}</p>
          <ul className="mt-8 space-y-3 text-white/85">
            <li className="flex items-center gap-3"><span className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center"><CalendarDays size={18} /></span> {t("Book multiple courts in seconds")}</li>
            <li className="flex items-center gap-3"><span className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center"><Users size={18} /></span> {t("Host or join social matches")}</li>
            <li className="flex items-center gap-3"><span className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center"><Gift size={18} /></span> {t("Earn points, redeem at the counter")}</li>
          </ul>
        </div>
        <p className="text-xs text-white/40">© {new Date().getFullYear()} FINZ Sports · Pura Kencana Clubhouse</p>
      </aside>

      <main className="relative flex flex-col justify-center py-10 px-4 sm:px-8 bg-brand-cream lg:bg-white">
        <ThemeToggle withLabel className="absolute top-4 right-4" />
        <div className="lg:hidden flex justify-center mb-6"><Logo className="h-28" /></div>
        <Outlet />
      </main>
    </div>
  );
}
