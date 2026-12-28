import { apiFetch } from "../../api";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Users, MapPin, Calendar, Clock, AlertCircle, X, Crown, Info } from "lucide-react";
import { levelBadge, type MatchSummary } from "./MatchLobby";
import { useConfirm } from "../../components/ConfirmDialog";
import { StatusBadge, KindTag, Notice, sportIcon, titleCase, initials } from "../../components/brand";
import { t, tn, tr } from "../../i18n";

type Player = { name: string; isHost: boolean; isYou: boolean };
type MatchDetail = MatchSummary & { players: Player[] };

export default function MatchDetails() {
  const navigate = useNavigate();
  const { id } = useParams();

  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, confirmDialog] = useConfirm();

  const load = useCallback(async () => {
    try {
      const res = await apiFetch(`/matches/${id}`);
      const data = await res.json();
      if (data.success) setMatch(data.match);
      else setError(data.message || t("Match not found."));
    } catch {
      setError(t("Failed to load the match."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const act = async (action: "join" | "leave" | "cancel") => {
    if (!match) return;
    const when = `${match.date}, ${match.time} – ${match.endTime}`;

    const ok = await confirm(
      action === "join" ? {
        title: t("Join this match?"),
        message: <p>{tr("{title}: {sport} at {court} on {when}. Please make sure you can show up on time.", { title: <strong>{match.title}</strong>, sport: t(match.sport), court: match.facility, when })}</p>,
        confirmText: t("Join Match"),
      }
      : action === "leave" ? {
        title: t("Leave this match?"),
        message: <p>{tr("Your slot in {title} will be given up and other players can take it.", { title: <strong>{match.title}</strong> })}</p>,
        confirmText: t("Leave Match"),
        tone: "danger",
      }
      : [ // cancelling is final: double confirmation
        {
          title: t("Cancel this match?"),
          message: <p>{tr(match.joined - 1 === 1 ? "All {n} player who joined {title} will lose their slot, and the match will be removed from the lobby." : "All {n} players who joined {title} will lose their slot, and the match will be removed from the lobby.", { n: match.joined - 1, title: <strong>{match.title}</strong> })}</p>,
          confirmText: t("Continue"),
          tone: "danger",
        },
        {
          title: t("Are you sure?"),
          message: <p>{tr("This cannot be undone. Your court booking (RM {amount}) is {nonRefundable} and stays under your name.", { amount: match.courtTotal, nonRefundable: <strong>{t("non-refundable")}</strong> })}</p>,
          confirmText: t("Yes, Cancel Match"),
          cancelText: t("Keep Match"),
          tone: "danger",
        },
      ]
    );
    if (!ok) return;

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await apiFetch(`/matches/${id}/${action}`, { method: "POST" });
      const data = await res.json();
      if (data.success) setNotice(data.message);
      else setError(data.message);
      await load(); // refresh players / status
    } catch {
      setError(t("Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const close = () => navigate("/user/matches");

  const upcoming = match && (match.status === "Open" || match.status === "Full");
  const canJoin = match && !match.isHost && !match.isJoined && match.status === "Open";
  const canLeave = match && !match.isHost && match.isJoined && upcoming;
  const canCancel = match && match.isHost && upcoming;
  const SportIcon = sportIcon(match?.sport);

  return (
    <div className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-50">
      <div className="bg-white modal-3d rounded-3xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[90dvh]">

        {loading ? (
          <div className="p-12 text-center text-slate-500">{t("Loading match...")}</div>
        ) : !match ? (
          <div className="p-12 text-center space-y-4">
            <AlertCircle size={40} className="mx-auto text-red-400" />
            <p className="text-slate-700 font-medium">{error || t("Match not found.")}</p>
            <button onClick={close} className="btn-3d btn-3d-match px-6 py-2.5 bg-match hover:bg-match-dark text-white rounded-xl font-bold">{t("Back to Lobby")}</button>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="bg-speed-match hero-3d shrink-0 p-5 sm:p-6 md:p-8 text-white">
              <button onClick={close} className="absolute right-4 top-4 text-white/70 hover:text-white z-20" aria-label={t("Close")}><X size={22} /></button>
              <SportIcon size={150} className="absolute -bottom-8 right-24 text-white/[0.07] pointer-events-none" />
              <div>
                <div className="flex flex-wrap gap-2 items-center mb-4 pr-8">
                  <KindTag kind="match" solid label={`${t("Social Match")} · ${t(match.sport)}`} />
                  <span className="rounded-md bg-white"><span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${levelBadge(match.level)}`}>{t(match.level)}</span></span>
                  <span className="rounded-full bg-white"><StatusBadge status={match.status} /></span>
                </div>
                <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold uppercase italic leading-none mb-2 break-words num-3d-light">{match.title}</h2>
                <p className="text-white/75">
                  {t("Hosted by")} <span className="text-white font-medium">{match.isHost ? t("You") : titleCase(match.host)}</span>
                </p>
              </div>
            </div>

            {/* Content */}
            <div className="p-4 sm:p-6 md:p-8 overflow-y-auto flex-1 app-canvas space-y-6">
              {notice && <Notice tone="success">{notice}</Notice>}
              {error && <Notice tone="error">{error}</Notice>}

              {/* The host's own words come first, so nobody has to scroll to find them */}
              {match.description && (
                <div className="surface-3d bg-white border-l-4 !border-l-match p-4 rounded-xl">
                  <h4 className="font-display text-lg font-bold uppercase tracking-wide text-brand-dark mb-1">{t("About this match")}</h4>
                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line break-words">{match.description}</p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Left: Info */}
                <div className="space-y-6">
                  <div className="surface-3d bg-white p-5 rounded-2xl space-y-4">
                    {[
                      { icon: MapPin, label: t((match.courtCount ?? 1) > 1 ? "Courts" : "Court"), value: match.facility + (match.location ? ` · ${match.location}` : "") },
                      { icon: Calendar, label: t("Date"), value: match.date },
                      { icon: Clock, label: t("Time"), value: `${match.time} – ${match.endTime} (${tn(match.duration, "{n} Hour", "{n} Hours")})` },
                    ].map(({ icon: Icon, label, value }) => (
                      <div key={label} className="flex items-center gap-3 text-slate-700">
                        <div className="w-10 h-10 rounded-xl bg-match chip-3d flex items-center justify-center text-white shrink-0"><Icon size={18} /></div>
                        <div>
                          <p className="text-xs text-slate-500">{label}</p>
                          <p className="font-semibold">{value}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right: Players */}
                <div className="space-y-6">
                  <div className="surface-3d bg-white p-5 rounded-2xl">
                    <div className="flex justify-between items-center mb-4">
                      <h4 className="font-display text-lg font-bold uppercase tracking-wide text-brand-dark flex items-center gap-2">
                        <Users size={18} className="text-match" /> {t("Players")}
                      </h4>
                      <span className="text-sm font-bold text-white bg-match chip-3d px-2.5 py-1 rounded-lg">
                        {match.joined} / {match.total}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {match.players.map((p, i) => (
                        <div key={i} className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 chip-3d ${
                              p.isHost ? "bg-brand-dark text-white" : p.isYou ? "bg-match text-white" : "bg-match-soft text-match"
                            }`}>
                              {initials(p.name)}
                            </div>
                            <span className="text-sm font-medium text-slate-700 truncate">
                              {titleCase(p.name)}{p.isYou ? ` (${t("You")})` : ""}
                            </span>
                          </div>
                          {p.isHost && <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-brand-dark"><Crown size={11} /> {t("Host")}</span>}
                        </div>
                      ))}
                      {Array.from({ length: Math.max(0, match.total - match.players.length) }).map((_, i) => (
                        <div key={`empty-${i}`} className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full border-2 border-dashed border-match/30 inset-3d" />
                          <span className="text-sm font-medium text-slate-400">{t("Open slot")}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200/80 border-l-4 border-l-match p-4 rounded-xl flex items-start gap-3">
                    <Info className="text-match shrink-0 mt-0.5" size={18} />
                    <p className="text-xs text-slate-600">
                      {match.isHost
                        ? tr("Your court booking ({amount}) is non-refundable, even if you cancel the match.", { amount: <strong>RM {match.courtTotal}</strong> })
                        : t("By joining, you agree to show up on time.")}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 sm:p-5 shrink-0 border-t border-slate-100 bg-white flex flex-wrap justify-end gap-3">
              <button onClick={close} className="btn-3d btn-3d-light px-4 sm:px-6 py-2.5 border border-slate-200 bg-white text-slate-600 rounded-xl font-medium">
                {t("Back")}
              </button>
              {canCancel && (
                <button onClick={() => act("cancel")} disabled={busy} className="btn-3d btn-3d-light px-4 sm:px-6 py-2.5 border border-red-200 bg-white text-red-600 rounded-xl font-bold">
                  {busy ? t("Cancelling...") : t("Cancel Match")}
                </button>
              )}
              {canLeave && (
                <button onClick={() => act("leave")} disabled={busy} className="btn-3d btn-3d-light px-4 sm:px-6 py-2.5 border border-red-200 bg-white text-red-600 rounded-xl font-bold">
                  {busy ? t("Leaving...") : t("Leave Match")}
                </button>
              )}
              {canJoin && (
                <button onClick={() => act("join")} disabled={busy} className="btn-3d btn-3d-match px-5 sm:px-8 py-2.5 bg-match hover:bg-match-dark text-white rounded-xl font-bold">
                  {busy ? t("Joining...") : t("Confirm Join")}
                </button>
              )}
            </div>
          </>
        )}
      </div>
      {confirmDialog}
    </div>
  );
}
