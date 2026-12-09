import { apiFetch } from "../../api";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Users, MapPin, Calendar, Clock, AlertCircle, X, Crown, Info } from "lucide-react";
import { levelBadge, type MatchSummary } from "./MatchLobby";
import { useConfirm } from "../../components/ConfirmDialog";
import { StatusBadge, KindTag, Notice, sportIcon, titleCase, initials } from "../../components/brand";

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
      else setError(data.message || "Match not found.");
    } catch {
      setError("Failed to load the match.");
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
        title: "Join this match?",
        message: <p><strong>{match.title}</strong>: {match.sport} at {match.facility} on {when}. Please make sure you can show up on time.</p>,
        confirmText: "Join Match",
      }
      : action === "leave" ? {
        title: "Leave this match?",
        message: <p>Your slot in <strong>{match.title}</strong> will be given up and other players can take it.</p>,
        confirmText: "Leave Match",
        tone: "danger",
      }
      : [ // cancelling is final: double confirmation
        {
          title: "Cancel this match?",
          message: <p>All {match.joined - 1} player{match.joined - 1 === 1 ? "" : "s"} who joined <strong>{match.title}</strong> will lose their slot, and the match will be removed from the lobby.</p>,
          confirmText: "Continue",
          tone: "danger",
        },
        {
          title: "Are you sure?",
          message: <p>This cannot be undone. Your court booking (RM {match.courtTotal}) is <strong>non-refundable</strong> and stays under your name.</p>,
          confirmText: "Yes, Cancel Match",
          cancelText: "Keep Match",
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
      setError("Something went wrong. Please try again.");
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
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[90vh]">

        {loading ? (
          <div className="p-12 text-center text-slate-500">Loading match...</div>
        ) : !match ? (
          <div className="p-12 text-center space-y-4">
            <AlertCircle size={40} className="mx-auto text-red-400" />
            <p className="text-slate-700 font-medium">{error || "Match not found."}</p>
            <button onClick={close} className="px-6 py-2.5 bg-match hover:bg-match-dark text-white rounded-xl font-bold">Back to Lobby</button>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="bg-speed-match p-6 md:p-8 text-white relative overflow-hidden">
              <button onClick={close} className="absolute right-4 top-4 text-white/70 hover:text-white z-20" aria-label="Close"><X size={22} /></button>
              <SportIcon size={150} className="absolute -bottom-8 right-24 text-white/[0.07] pointer-events-none" />
              <div className="relative z-10">
                <div className="flex flex-wrap gap-2 items-center mb-4 pr-8">
                  <KindTag kind="match" solid label={`Social Match · ${match.sport}`} />
                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${levelBadge(match.level)}`}>{match.level}</span>
                  <span className="rounded-full bg-white"><StatusBadge status={match.status} /></span>
                </div>
                <h2 className="font-display text-4xl font-bold uppercase italic leading-none mb-2 break-words">{match.title}</h2>
                <p className="text-white/75">
                  Hosted by <span className="text-white font-medium">{match.isHost ? "You" : titleCase(match.host)}</span>
                </p>
              </div>
            </div>

            {/* Content */}
            <div className="p-6 md:p-8 overflow-y-auto flex-1 bg-brand-cream space-y-6">
              {notice && <Notice tone="success">{notice}</Notice>}
              {error && <Notice tone="error">{error}</Notice>}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Left: Info */}
                <div className="space-y-6">
                  <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
                    {[
                      { icon: MapPin, label: "Court", value: match.facility + (match.location ? ` · ${match.location}` : "") },
                      { icon: Calendar, label: "Date", value: match.date },
                      { icon: Clock, label: "Time", value: `${match.time} – ${match.endTime} (${match.duration} Hour${match.duration > 1 ? "s" : ""})` },
                    ].map(({ icon: Icon, label, value }) => (
                      <div key={label} className="flex items-center gap-3 text-slate-700">
                        <div className="w-10 h-10 rounded-xl bg-match-soft flex items-center justify-center text-match shrink-0"><Icon size={18} /></div>
                        <div>
                          <p className="text-xs text-slate-500">{label}</p>
                          <p className="font-semibold">{value}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div>
                    <h4 className="font-display text-lg font-bold uppercase tracking-wide text-brand-dark mb-2">About this match</h4>
                    <p className="text-sm text-slate-600 leading-relaxed bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm whitespace-pre-line">
                      {match.description || "No description provided."}
                    </p>
                  </div>
                </div>

                {/* Right: Players */}
                <div className="space-y-6">
                  <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
                    <div className="flex justify-between items-center mb-4">
                      <h4 className="font-display text-lg font-bold uppercase tracking-wide text-brand-dark flex items-center gap-2">
                        <Users size={18} className="text-match" /> Players
                      </h4>
                      <span className="text-sm font-bold text-match bg-match-soft px-2 py-1 rounded-lg">
                        {match.joined} / {match.total}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {match.players.map((p, i) => (
                        <div key={i} className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                              p.isHost ? "bg-brand-dark text-white" : p.isYou ? "bg-match text-white" : "bg-match-soft text-match"
                            }`}>
                              {initials(p.name)}
                            </div>
                            <span className="text-sm font-medium text-slate-700 truncate">
                              {titleCase(p.name)}{p.isYou ? " (You)" : ""}
                            </span>
                          </div>
                          {p.isHost && <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-brand-dark"><Crown size={11} /> Host</span>}
                        </div>
                      ))}
                      {Array.from({ length: Math.max(0, match.total - match.players.length) }).map((_, i) => (
                        <div key={`empty-${i}`} className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full border-2 border-dashed border-match/30" />
                          <span className="text-sm font-medium text-slate-400">Open slot</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200/80 border-l-4 border-l-match p-4 rounded-xl flex items-start gap-3">
                    <Info className="text-match shrink-0 mt-0.5" size={18} />
                    <p className="text-xs text-slate-600">
                      {match.isHost
                        ? <>Your court booking (<strong>RM {match.courtTotal}</strong>) is non-refundable, even if you cancel the match.</>
                        : <>By joining, you agree to show up on time.</>}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-5 border-t border-slate-100 bg-white flex flex-wrap justify-end gap-3">
              <button onClick={close} className="px-6 py-2.5 border border-slate-200 text-slate-600 rounded-xl font-medium hover:bg-slate-50 transition-colors">
                Back
              </button>
              {canCancel && (
                <button onClick={() => act("cancel")} disabled={busy} className="px-6 py-2.5 border border-red-200 text-red-600 rounded-xl font-bold hover:bg-red-50">
                  {busy ? "Cancelling..." : "Cancel Match"}
                </button>
              )}
              {canLeave && (
                <button onClick={() => act("leave")} disabled={busy} className="px-6 py-2.5 border border-red-200 text-red-600 rounded-xl font-bold hover:bg-red-50">
                  {busy ? "Leaving..." : "Leave Match"}
                </button>
              )}
              {canJoin && (
                <button onClick={() => act("join")} disabled={busy} className="px-8 py-2.5 bg-match hover:bg-match-dark text-white rounded-xl font-bold shadow-md shadow-match/25 transition-all">
                  {busy ? "Joining..." : "Confirm Join"}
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
