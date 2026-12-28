import { useEffect, useRef, useState } from "react";
import { Check, Save, Sparkles } from "lucide-react";
import { apiFetch } from "../api";
import { t } from "../i18n";
import { Notice, Panel, btn, saveUser, sportIcon, useCurrentUser } from "./brand";

const SPORTS = ["Badminton", "Futsal", "Pickleball"];
const LEVELS = ["Beginner", "Intermediate", "Advanced"];

/** Profile panel: favourite sports, skill level and the on/off switch for "Recommended for you" in the match lobby. */
export function MatchPreferences() {
  const user = useCurrentUser();
  const box = useRef<HTMLDivElement>(null);
  const saved = {
    favouriteSports: SPORTS.filter((s) => user?.favouriteSports?.includes(s)),
    skillLevel: user?.skillLevel ?? null,
    recommendMatches: user?.recommendMatches !== false, // on unless turned off
  };
  const savedKey = JSON.stringify(saved);
  const [form, setForm] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const changed = JSON.stringify(form) !== savedKey;

  useEffect(() => setForm(saved), [savedKey]); // the profile is refreshed from the server after the page opens
  useEffect(() => {
    if (window.location.hash === "#match-preferences") box.current?.scrollIntoView({ block: "center" });
  }, []);

  const change = (part: Partial<typeof saved>) => { setStatus(null); setForm({ ...form, ...part }); };
  const toggleSport = (s: string) =>
    change({ favouriteSports: SPORTS.filter((x) => (x === s) !== form.favouriteSports.includes(x)) });

  const save = async () => {
    setSaving(true);
    try {
      const data = await (await apiFetch("/profile/match-preferences", { method: "PUT", body: JSON.stringify(form) })).json();
      if (data.success) saveUser(data.user);
      setStatus({ type: data.success ? "success" : "error", message: data.message || t("Update failed.") });
    } catch {
      setStatus({ type: "error", message: t("Failed to connect to the server.") });
    } finally {
      setSaving(false);
    }
  };

  const choice = (on: boolean) =>
    `inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 text-sm font-semibold transition ${on ? "border-match bg-match-soft text-match" : "raised-3d bg-white border-transparent text-slate-600 hover:border-slate-300"}`;
  const heading = "text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2";

  return (
    <div ref={box} id="match-preferences">
      <Panel title={t("Match Preferences")} icon={Sparkles}>
        <div className="space-y-5">
          {status && <Notice tone={status.type}>{status.message}</Notice>}

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-slate-800">{t("Recommended for you")}</p>
              <p className="text-sm text-slate-500">{t("Show social matches that fit you in the Match Lobby.")}</p>
            </div>
            <button type="button" role="switch" aria-checked={form.recommendMatches} aria-label={t("Recommended for you")}
              onClick={() => change({ recommendMatches: !form.recommendMatches })}
              className={`relative w-14 h-8 rounded-full shrink-0 transition-colors inset-3d ${form.recommendMatches ? "!bg-match" : "bg-slate-300"}`}>
              <span className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-[#fff] shadow transition-transform ${form.recommendMatches ? "translate-x-6" : ""}`} />
            </button>
          </div>

          {form.recommendMatches && (
            <>
              <div role="group" aria-label={t("Favourite sports")}>
                <p className={heading}>{t("Favourite sports")}</p>
                <div className="flex flex-wrap gap-2">
                  {SPORTS.map((s) => {
                    const on = form.favouriteSports.includes(s);
                    const Icon = on ? Check : sportIcon(s);
                    return <button type="button" key={s} aria-pressed={on} onClick={() => toggleSport(s)} className={choice(on)}><Icon size={16} /> {t(s)}</button>;
                  })}
                </div>
              </div>
              <div role="group" aria-label={t("Skill level")}>
                <p className={heading}>{t("Skill level")}</p>
                <div className="flex flex-wrap gap-2">
                  {LEVELS.map((l) => {
                    const on = form.skillLevel === l;
                    return <button type="button" key={l} aria-pressed={on} onClick={() => change({ skillLevel: on ? null : l })} className={choice(on)}>{on && <Check size={16} />} {t(l)}</button>;
                  })}
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end">
            <button type="button" onClick={save} disabled={saving || !changed} className={btn.match}><Save size={16} /> {saving ? t("Saving...") : t("Save Changes")}</button>
          </div>
        </div>
      </Panel>
    </div>
  );
}
