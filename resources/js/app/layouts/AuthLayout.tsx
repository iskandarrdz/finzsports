import { Outlet } from "react-router";
import { CalendarDays, Users, Gift, Clock } from "lucide-react";
import { Logo, sportIcon } from "../components/brand";
import { LanguageToggle } from "../components/LanguageToggle";
import { ThemeToggle } from "../components/ThemeToggle";
import { t } from "../i18n";

/** Sign-in / register screens: brand panel on the left, form on the right. */
export default function AuthLayout() {
  return (
    <div className="min-h-screen grid lg:grid-cols-2 font-sans text-slate-900 app-canvas">
      <aside className="hidden lg:flex bg-speed hero-3d text-white flex-col justify-between p-12">
        <Logo variant="light" className="h-28 self-start drop-shadow-[0_8px_16px_rgba(0,0,0,.5)]" />
        <div className="max-w-md">
          <h1 className="font-display text-7xl font-bold uppercase italic leading-[0.88] num-3d-light">
            {t("Book.")}<br />{t("Play.")}<br /><span className="text-brand-primary">{t("Win.")}</span>
          </h1>

          {/* Opening hours + sports, laid out as a card */}
          <div className="mt-8 rounded-2xl bg-white/[0.07] backdrop-blur-md border border-white/10 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,.12),0_18px_36px_-18px_rgba(0,0,0,.7)]">
            <div className="flex items-center gap-4">
              <span className="w-12 h-12 rounded-xl bg-brand-primary chip-3d flex items-center justify-center shrink-0"><Clock size={22} /></span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/60">{t("Open daily")}</p>
                <p className="font-display text-3xl font-bold leading-none tabular-nums num-3d-light">08:00 – 02:00</p>
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-3 gap-2">
              {["Badminton", "Futsal", "Pickleball"].map((s) => {
                const Icon = sportIcon(s);
                return (
                  <span key={s} className="flex items-center justify-center gap-1.5 rounded-lg bg-black/25 inset-3d py-2 text-sm font-semibold">
                    <Icon size={15} className="text-brand-primary" /> {t(s)}
                  </span>
                );
              })}
            </div>
          </div>

          <ul className="mt-8 space-y-3 text-white/90">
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

      <main className="relative flex flex-col justify-center pt-20 pb-10 lg:pt-10 px-4 sm:px-8">
        <div className="absolute top-4 right-4 flex items-center gap-2">
          <LanguageToggle />
          <ThemeToggle withLabel />
        </div>
        <div className="lg:hidden flex justify-center mb-6"><Logo className="h-24" /></div>
        <div className="page-in"><Outlet /></div>
      </main>
    </div>
  );
}
