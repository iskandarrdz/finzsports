import { Check, Languages, Moon, Sun, Palette } from "lucide-react";
import { apiFetch } from "../api";
import { PageHeader, Panel } from "../components/brand";
import { LANGUAGES, setLang, t, useLang, type Lang } from "../i18n";
import { setTheme, useTheme, type Theme } from "../theme";

/** Settings for members (/user/settings) and staff (/admin/dashboard/settings): language and day / night mode. */
export default function Settings() {
  const lang = useLang();
  const [theme] = useTheme();

  const chooseLang = (code: Lang) => {
    if (code === lang) return;
    setLang(code);
    // Remember it on the account too, so emails and PDF receipts use the same language
    if (localStorage.getItem("token")) {
      apiFetch("/profile/locale", { method: "PUT", body: JSON.stringify({ locale: code }) }).catch(() => {});
    }
  };

  const THEMES: { code: Theme; name: string; hint: string; icon: typeof Sun }[] = [
    { code: "light", name: t("Day mode"), hint: t("Light background, best in daylight."), icon: Sun },
    { code: "dark", name: t("Night mode"), hint: t("Dark background, easier on the eyes at night."), icon: Moon },
  ];

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader eyebrow={t("Preferences")} title={t("Settings")} subtitle={t("Choose how FINZ Sports looks and which language it uses.")} />

      <Panel title={t("Language")} icon={Languages}>
        <p className="text-sm text-slate-500 -mt-1 mb-4">
          {t("Used on every page, and in the emails and PDF receipts we send you.")}
        </p>
        <div className="grid sm:grid-cols-2 gap-3" role="radiogroup" aria-label={t("Language")}>
          {LANGUAGES.map((l) => {
            const on = lang === l.code;
            return (
              <button key={l.code} type="button" role="radio" aria-checked={on} onClick={() => chooseLang(l.code)}
                className={`flex items-center gap-4 p-4 rounded-2xl border-2 text-left transition-all ${on ? "border-brand-primary bg-brand-primary/5" : "border-slate-200 hover:border-slate-300"}`}>
                <span className={`w-12 h-12 rounded-xl flex items-center justify-center font-display text-lg font-bold shrink-0 ${on ? "bg-brand-primary text-white" : "bg-slate-100 text-slate-600"}`}>{l.flag}</span>
                <span className="flex-1 min-w-0">
                  <span className="block font-bold text-slate-800">{l.native}</span>
                  <span className="block text-xs text-slate-500">{l.code === "ms" ? "Malay (Malaysia)" : "Bahasa Inggeris"}</span>
                </span>
                {on && <Check size={20} className="text-brand-primary shrink-0" />}
              </button>
            );
          })}
        </div>
      </Panel>

      <Panel title={t("Appearance")} icon={Palette}>
        <div className="grid sm:grid-cols-2 gap-3" role="radiogroup" aria-label={t("Appearance")}>
          {THEMES.map((m) => {
            const on = theme === m.code;
            return (
              <button key={m.code} type="button" role="radio" aria-checked={on} onClick={() => setTheme(m.code)}
                className={`flex items-center gap-4 p-4 rounded-2xl border-2 text-left transition-all ${on ? "border-brand-primary bg-brand-primary/5" : "border-slate-200 hover:border-slate-300"}`}>
                <span className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${on ? "bg-brand-primary text-white" : "bg-slate-100 text-slate-600"}`}><m.icon size={22} /></span>
                <span className="flex-1 min-w-0">
                  <span className="block font-bold text-slate-800">{m.name}</span>
                  <span className="block text-xs text-slate-500">{m.hint}</span>
                </span>
                {on && <Check size={20} className="text-brand-primary shrink-0" />}
              </button>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
