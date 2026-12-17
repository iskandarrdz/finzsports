import { apiFetch } from "../api";
import { LANGUAGES, setLang, t, useLang, type Lang } from "../i18n";
import { getToken } from "../session";

/** English / Bahasa Melayu switch, shown next to the day / night button. */
export function LanguageToggle({ className = "" }: { className?: string }) {
  const lang = useLang();

  const choose = (code: Lang) => {
    if (code === lang) return;
    setLang(code);
    // Remember it on the account too, so emails and PDF receipts use the same language
    if (getToken()) {
      apiFetch("/profile/locale", { method: "PUT", body: JSON.stringify({ locale: code }) }).catch(() => {});
    }
  };

  return (
    <div role="group" aria-label={t("Language")} className={`inline-flex shrink-0 rounded-full bg-slate-100 inset-3d p-0.5 ${className}`}>
      {LANGUAGES.map((l) => (
        <button key={l.code} type="button" onClick={() => choose(l.code)} title={l.native} aria-label={l.native} aria-pressed={lang === l.code}
          className={`h-8 min-w-8 px-1.5 rounded-full text-xs font-bold transition-colors ${lang === l.code ? "chip-3d bg-brand-primary text-white" : "text-slate-600 hover:text-brand-dark"}`}>
          {l.flag}
        </button>
      ))}
    </div>
  );
}
