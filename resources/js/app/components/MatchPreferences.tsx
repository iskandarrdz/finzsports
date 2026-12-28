import { useEffect, useRef, useState } from "react";
import { Check, Dumbbell } from "lucide-react";
import { apiFetch } from "../api";
import { t } from "../i18n";
import { Notice, Panel, saveUser, sportIcon, useCurrentUser } from "./brand";

const SPORTS = ["Badminton", "Futsal", "Pickleball"];
const LEVELS = ["Beginner", "Intermediate", "Advanced"];

type Levels = Record<string, string | null>; // null: sport chosen, level not yet

/** Only sports with a level are saved. */
const complete = (levels: Levels) => Object.fromEntries(Object.entries(levels).filter(([, level]) => level));

/**
 * Profile panel: favourite sports with a level each. Matches that fit are marked in the lobby.
 * Every change saves by itself, so there is no Save button.
 */
export function MatchPreferences() {
  const user = useCurrentUser();
  const queue = useRef(Promise.resolve()); // saves run one after another, so the last choice always wins
  const pending = useRef(0);
  const [levels, setLevels] = useState<Levels>({});
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const showSaved = (u: typeof user) => setLevels({ ...u?.sportLevels });
  const savedKey = JSON.stringify(user?.sportLevels);
  useEffect(() => { if (pending.current === 0) showSaved(user); }, [savedKey]); // the page refreshes the profile from the server

  const save = (next: Levels) => {
    setStatus(null);
    pending.current++;
    queue.current = queue.current.then(async () => {
      let error = "";
      try {
        const data = await (await apiFetch("/profile/match-preferences", { method: "PUT", body: JSON.stringify({ sportLevels: complete(next) }) })).json();
        if (data.success) saveUser(data.user);
        else error = data.message || t("Update failed.");
      } catch {
        error = t("Failed to connect to the server.");
      }
      pending.current--;
      if (error) {
        setStatus({ type: "error", message: error });
        if (pending.current === 0) showSaved(JSON.parse(localStorage.getItem("user") || "null")); // back to what is really saved
      } else if (pending.current === 0) setStatus({ type: "success", message: t("Saved") });
    });
  };

  const setLevel = (sport: string, level: string) => {
    const next = { ...levels, [sport]: level };
    setLevels(next);
    save(next);
  };
  const toggleSport = (sport: string) => {
    const next = { ...levels };
    if (sport in next) {
      delete next[sport];
      setLevels(next);
      if (levels[sport] || user?.sportLevels?.[sport] !== undefined) save(next);
    } else {
      setStatus(null);
      setLevels({ ...next, [sport]: null }); // saved once a level is chosen
    }
  };

  const choice = (chosen: boolean) =>
    `inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border-2 text-sm font-semibold transition ${chosen ? "border-match bg-match-soft text-match" : "raised-3d bg-white border-transparent text-slate-600 hover:border-slate-300"}`;

  return (
    <div id="match-preferences">
      <Panel title={t("My Sports & Skill Level")} icon={Dumbbell}
        action={status?.type === "success" ? <span role="status" className="text-sm font-semibold text-match flex items-center gap-1"><Check size={15} /> {status.message}</span> : undefined}>
        <div className="space-y-5">
          {status?.type === "error" && <Notice tone="error">{status.message}</Notice>}

          <div>
            <p className="text-sm text-slate-500 mb-3">{t("Choose your favourite sports and your level in each. Matches that fit are marked in the Match Lobby.")}</p>
            <div className="space-y-2.5">
              {SPORTS.map((s) => {
                const chosen = s in levels;
                const Icon = sportIcon(s);
                return (
                  <div key={s} role="group" aria-label={t(s)} className={`rounded-2xl border-2 p-3 transition ${chosen ? "border-match/40" : "border-slate-100"}`}>
                    <button type="button" aria-pressed={chosen} onClick={() => toggleSport(s)} className="w-full flex items-center gap-3 text-left">
                      <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${chosen ? "chip-3d bg-match text-white" : "bg-slate-100 text-slate-500"}`}><Icon size={17} /></span>
                      <span className="flex-1 font-semibold text-slate-800">{t(s)}</span>
                      <span className={`w-6 h-6 rounded-md border-2 flex items-center justify-center shrink-0 ${chosen ? "bg-match border-match text-white" : "border-slate-300"}`}>{chosen && <Check size={15} />}</span>
                    </button>
                    {chosen && (
                      <div className="mt-3">
                        {!levels[s] && <p className="text-sm text-match font-medium mb-2">{t("Choose your level")}</p>}
                        <div className="flex flex-wrap gap-2">
                          {LEVELS.map((l) => (
                            <button type="button" key={l} aria-pressed={levels[s] === l} onClick={() => levels[s] !== l && setLevel(s, l)} className={choice(levels[s] === l)}>{t(l)}</button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
}
