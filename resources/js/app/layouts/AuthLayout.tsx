import { Outlet } from "react-router";
import { CalendarDays, Users, Gift } from "lucide-react";
import { Logo } from "../components/brand";
import { ThemeToggle } from "../components/ThemeToggle";
import { t } from "../i18n";

/** Sign-in / register screens: brand panel on the left, form on the right. */
export default function AuthLayout() {
  return (
    <div className="min-h-screen grid lg:grid-cols-2 font-sans text-slate-900 app-canvas">
      <aside className="hidden lg:flex bg-speed hero-3d text-white flex-col justify-between p-12">
        <Logo variant="light" className="h-36 self-start drop-shadow-[0_8px_16px_rgba(0,0,0,.5)]" />
        <div className="max-w-md">
          <h1 className="font-display text-7xl font-bold uppercase italic leading-[0.88] num-3d-light">
            {t("Book.")}<br />{t("Play.")}<br /><span className="text-brand-primary">{t("Win.")}</span>
          </h1>
          <ul className="mt-10 space-y-3 text-white/90">
            {[
              { icon: CalendarDays, text: "Book multiple courts in seconds", tone: "bg-brand-primary" },
              { icon: Users, text: "Host or join social matches", tone: "bg-match" },
              { icon: Gift, text: "Earn points, redeem at the counter", tone: "bg-white/15" },
            ].map(({ icon: Icon, text, tone }) => (
              <li key={text} className="flex items-center gap-3 font-medium">
                <span className={`w-10 h-10 rounded-xl flex items-center justify-center chip-3d ${tone}`}><Icon size={18} /></span> {t(text)}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-white/40">© {new Date().getFullYear()} FINZ Sports · Pura Kencana Clubhouse</p>
      </aside>

      <main className="relative flex flex-col justify-center py-10 px-4 sm:px-8">
        <ThemeToggle withLabel className="absolute top-4 right-4" />
        <div className="lg:hidden flex justify-center mb-6"><Logo className="h-24" /></div>
        <div className="page-in"><Outlet /></div>
      </main>
    </div>
  );
}
