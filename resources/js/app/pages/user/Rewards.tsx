import { apiFetch } from "../../api";
import { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useConfirm } from "../../components/ConfirmDialog";
import { t, tr } from "../../i18n";
import { PageHeader, Spinner, btn, seg, pill } from "../../components/brand";
import {
  Trophy, Gift, Star, Clock, AlertCircle, Coffee, Dumbbell, Shirt, Ticket, X, CheckCircle, History, QrCode,
} from "lucide-react";

type Reward = {
  id: number;
  name: string;
  description: string | null;
  category: "Food & Beverage" | "Equipment" | "Merchandise" | "Court";
  points: number;
  validDays: number;
  outOfStock: boolean;
};

type Voucher = {
  id: number;
  code: string;
  rewardName: string;
  description: string | null;
  category: Reward["category"];
  pointsSpent: number;
  status: "Active" | "Claimed" | "Expired";
  claimedOn: string;
  expiresOn: string;
  collectedOn: string | null;
};

type HistoryItem = { title: string; date: string; points: number };

const CATEGORIES = ["All", "Food & Beverage", "Equipment", "Merchandise", "Court"] as const;

const categoryIcon = (c: string) =>
  c === "Food & Beverage" ? Coffee : c === "Equipment" ? Dumbbell : c === "Merchandise" ? Shirt : Trophy;

const getTier = (lifetime: number) =>
  t(lifetime >= 5000 ? "Platinum Member" : lifetime >= 1000 ? "Gold Member" : "Silver Member");

type Tab = "catalog" | "vouchers" | "history";

export default function Rewards() {
  const [tab, setTab] = useState<Tab>("catalog");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("All");

  const [points, setPoints] = useState(0);
  const [lifetime, setLifetime] = useState(0);
  const [activeCount, setActiveCount] = useState(0);
  const [catalog, setCatalog] = useState<Reward[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [confirming, setConfirming] = useState<Reward | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState("");
  const [showVoucher, setShowVoucher] = useState<Voucher | null>(null);
  const [justClaimed, setJustClaimed] = useState(false);
  const [confirm, confirmDialog] = useConfirm();

  const memberName = (() => {
    try { return JSON.parse(localStorage.getItem("user") || "{}").userFullName ?? ""; } catch { return ""; }
  })();

  const load = useCallback(async () => {
    try {
      const [rRes, vRes] = await Promise.all([apiFetch("/rewards"), apiFetch("/rewards/vouchers")]);
      const r = await rRes.json();
      const v = await vRes.json();
      if (!r.success) throw new Error(r.message);
      setPoints(r.currentPoints);
      setLifetime(r.lifetimePoints);
      setActiveCount(r.activeVouchers);
      setCatalog(r.catalog);
      setHistory(r.history);
      if (v.success) setVouchers(v.vouchers);
    } catch {
      setError(t("Failed to load your rewards. Please try again."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const claim = async () => {
    if (!confirming) return;

    // Second confirmation: points can't be returned once spent
    const ok = await confirm({
      title: t("Spend {n} points?", { n: confirming.points.toLocaleString() }),
      message: (
        <>
          <p>{tr("You'll receive a voucher for {reward} to collect at the counter within {days} days.", { reward: <strong>{confirming.name}</strong>, days: confirming.validDays })}</p>
          <p className="font-medium text-slate-700">{t("Points cannot be returned once claimed.")}</p>
        </>
      ),
      confirmText: t("Yes, Claim"),
      tone: "payment",
    });
    if (!ok) return;

    setClaiming(true);
    setClaimError("");
    try {
      const res = await apiFetch(`/rewards/${confirming.id}/claim`, { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setConfirming(null);
        setPoints(data.currentPoints);
        setJustClaimed(true);
        setShowVoucher(data.voucher);
        load(); // refresh vouchers, history, stock
      } else {
        setClaimError(data.message || t("Could not claim this reward."));
      }
    } catch {
      setClaimError(t("Could not claim this reward. Please check your connection."));
    } finally {
      setClaiming(false);
    }
  };

  if (loading) return <Spinner label={t("Loading rewards...")} />;
  if (error) return <div className="p-8 text-center text-red-500">{error}</div>;

  const visibleCatalog = catalog.filter((r) => category === "All" || r.category === category);

  return (
    <div className="max-w-6xl mx-auto space-y-8 relative">
      <PageHeader title={t("Loyalty Rewards")} />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-gradient-to-br from-brand-primary to-brand-red-dark hero-3d lift-3d p-6 rounded-2xl text-white">
          <div className="flex justify-between items-start">
            <p className="text-xs font-bold uppercase tracking-wider text-white/75">{t("Available Points")}</p>
            <div className="w-11 h-11 rounded-xl bg-white/15 chip-3d flex items-center justify-center"><Trophy size={22} /></div>
          </div>
          <p className="font-display text-6xl font-bold leading-none mt-1 num-3d-light">{points.toLocaleString()}</p>
          <p className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/25 text-xs font-bold uppercase tracking-wide"><Star size={12} className="fill-amber-400 text-amber-400" /> {getTier(lifetime)}</p>
        </div>

        <div className="surface-3d lift-3d bg-white p-6 rounded-2xl">
          <div className="flex justify-between items-start">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{t("Lifetime Points Earned")}</p>
            <div className="w-11 h-11 rounded-xl bg-brand-dark text-white chip-3d flex items-center justify-center"><Star size={20} /></div>
          </div>
          <p className="font-display text-5xl font-bold text-brand-dark leading-none mt-1 num-3d">{lifetime.toLocaleString()}</p>
        </div>

        <button onClick={() => setTab("vouchers")} className="surface-3d lift-3d text-left bg-white p-6 rounded-2xl hover:!border-brand-primary">
          <div className="flex justify-between items-start">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{t("Vouchers Ready to Collect")}</p>
            <div className="w-11 h-11 rounded-xl bg-brand-primary text-white chip-3d flex items-center justify-center"><Ticket size={20} /></div>
          </div>
          <p className="font-display text-5xl font-bold text-brand-dark leading-none mt-1 num-3d">{activeCount}</p>
        </button>
      </div>

      {/* Tabs */}
      <div className={`${seg.track} max-w-full overflow-x-auto`}>
        {([
          ["catalog", t("Rewards"), Gift],
          ["vouchers", `${t("My Vouchers")}${activeCount ? ` (${activeCount})` : ""}`, Ticket],
          ["history", t("Points History"), History],
        ] as [Tab, string, typeof Gift][]).map(([key, label, Icon]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`${seg.item(tab === key)} flex items-center gap-2 whitespace-nowrap`}>
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      {/* Catalog */}
      {tab === "catalog" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <button key={c} onClick={() => setCategory(c)} className={pill(category === c)}>
                {t(c)}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleCatalog.map((reward) => {
              const Icon = categoryIcon(reward.category);
              const affordable = points >= reward.points;
              const disabled = !affordable || reward.outOfStock;
              return (
                <div key={reward.id} className="surface-3d lift-3d bg-white p-5 rounded-2xl flex flex-col h-full">
                  <div className="flex-1 mb-4">
                    <div className="flex items-start justify-between mb-4">
                      <div className="w-12 h-12 bg-brand-primary chip-3d rounded-xl flex items-center justify-center text-white">
                        <Icon size={24} />
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t(reward.category)}</span>
                    </div>
                    <h4 className="font-display text-xl font-bold uppercase leading-tight text-brand-dark mb-1">{reward.name}</h4>
                    {reward.description && <p className="text-sm text-slate-500 mb-2">{reward.description}</p>}
                    <p className="text-xs text-slate-500 flex items-center gap-1">
                      <Clock size={14} /> {t("Collect within {n} days of claiming", { n: reward.validDays })}
                    </p>
                  </div>
                  <div className="flex items-center justify-between mt-auto pt-4 border-t border-slate-100">
                    <span className={`font-display text-2xl font-bold ${affordable ? "text-brand-primary num-3d" : "text-slate-400"}`}>
                      {t("{n} pts", { n: reward.points.toLocaleString() })}
                    </span>
                    <button
                      onClick={() => { setClaimError(""); setConfirming(reward); }}
                      disabled={disabled}
                      className={`px-4 py-2 rounded-xl text-sm font-bold ${
                        disabled ? "bg-slate-100 inset-3d text-slate-400 cursor-not-allowed" : "btn-3d bg-brand-primary hover:bg-brand-red-dark text-white"
                      }`}
                    >
                      {reward.outOfStock ? t("Out of Stock") : affordable ? t("Claim") : t("Need {n} more", { n: (reward.points - points).toLocaleString() })}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* My Vouchers */}
      {tab === "vouchers" && (
        vouchers.length === 0 ? (
          <div className="surface-3d text-center py-12 bg-white rounded-2xl">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-slate-100 inset-3d flex items-center justify-center text-slate-400 mb-3"><Ticket size={28} /></div>
            <p className="font-semibold text-slate-700">{t("No vouchers yet.")}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {vouchers.map((v) => {
              const Icon = categoryIcon(v.category);
              const active = v.status === "Active";
              return (
                <button key={v.id} onClick={() => { setJustClaimed(false); setShowVoucher(v); }}
                  className={`relative overflow-hidden text-left p-5 pl-7 rounded-2xl flex flex-col gap-3 ${
                    active ? "surface-3d lift-3d bg-white" : "bg-slate-100 inset-3d opacity-70"
                  }`}>
                  <span className={`absolute left-0 top-0 bottom-0 w-2 bar-3d ${active ? "bg-brand-primary" : "bg-slate-300"}`} />
                  <div className="flex items-start justify-between">
                    <div className="w-10 h-10 bg-brand-primary chip-3d rounded-xl flex items-center justify-center text-white"><Icon size={20} /></div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      active ? "bg-brand-dark text-white" : v.status === "Claimed" ? "bg-slate-200 text-slate-600" : "bg-red-100 text-red-600"
                    }`}>
                      {t(v.status === "Active" ? "Ready to collect" : v.status === "Claimed" ? "Collected" : "Expired")}
                    </span>
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-800">{v.rewardName}</h4>
                    <p className="font-mono text-sm text-slate-500 tracking-wider">{v.code}</p>
                  </div>
                  <p className="text-xs text-slate-500">
                    {v.status === "Claimed" ? t("Collected {date}", { date: v.collectedOn ?? "" }) : v.status === "Expired" ? t("Expired {date}", { date: v.expiresOn }) : t("Collect by {date}", { date: v.expiresOn })}
                  </p>
                  {active && (
                    <span className="text-sm font-semibold text-brand-primary flex items-center gap-1.5"><QrCode size={16} /> {t("Show at counter")}</span>
                  )}
                </button>
              );
            })}
          </div>
        )
      )}

      {/* Points History */}
      {tab === "history" && (
        <div className="surface-3d bg-white rounded-2xl p-5 space-y-4 max-w-2xl">
          {history.length === 0 ? (
            <p className="text-slate-500 text-sm text-center py-4">{t("No points activity yet. Book a court to start earning.")}</p>
          ) : history.map((h, i) => (
            <div key={i} className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
              <div className="min-w-0">
                <p className="font-medium text-sm text-slate-800 truncate">{h.title}</p>
                <p className="text-xs text-slate-500">{h.date}</p>
              </div>
              <span className={`font-bold text-sm whitespace-nowrap ${h.points >= 0 ? "text-brand-primary" : "text-red-500"}`}>
                {t("{n} pts", { n: h.points >= 0 ? `+${h.points}` : h.points })}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Claim confirmation */}
      {confirming && (
        <div className="fixed inset-0 !m-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white modal-3d rounded-3xl max-w-sm w-full overflow-hidden p-6">
            <h3 className="font-display text-3xl font-bold uppercase italic text-brand-dark mb-4 text-center">{t("Claim Reward")}</h3>

            <div className="bg-slate-100 inset-3d p-4 rounded-2xl mb-6 text-center">
              <p className="text-slate-700 font-semibold mb-1">{confirming.name}</p>
              <p className="font-display text-4xl font-bold text-brand-primary num-3d">{t("{n} pts", { n: confirming.points.toLocaleString() })}</p>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">{t("Available Points")}</span>
                <span className="font-medium text-slate-800">{t("{n} pts", { n: points.toLocaleString() })}</span>
              </div>
              <div className="flex justify-between text-sm text-red-500">
                <span>{t("This Reward")}</span>
                <span className="font-medium">-{t("{n} pts", { n: confirming.points.toLocaleString() })}</span>
              </div>
              <div className="flex justify-between text-sm border-t border-slate-200 pt-3 font-bold">
                <span className="text-slate-800">{t("Remaining")}</span>
                <span className="text-brand-primary">{t("{n} pts", { n: (points - confirming.points).toLocaleString() })}</span>
              </div>
            </div>

            {claimError && <p className="text-sm text-red-600 mb-4 flex items-center gap-1.5"><AlertCircle size={16} /> {claimError}</p>}

            <div className="flex gap-3">
              <button onClick={() => setConfirming(null)} disabled={claiming}
                className={`${btn.ghost} flex-1`}>
                {t("Cancel")}
              </button>
              <button onClick={claim} disabled={claiming}
                className={`${btn.primary} flex-1 font-bold`}>
                {claiming ? t("Claiming...") : t("Claim")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Voucher (show at counter) */}
      {showVoucher && (
        <div className="fixed inset-0 !m-0 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white modal-3d rounded-3xl max-w-sm w-full overflow-hidden">
            <div className="bg-gradient-to-br from-brand-primary to-brand-dark hero-3d p-5 text-white text-center">
              <button onClick={() => setShowVoucher(null)} className="absolute right-4 top-4 text-white/70 hover:text-white" aria-label={t("Close")}><X size={20} /></button>
              {justClaimed && <p className="text-sm text-brand-secondary flex items-center justify-center gap-1.5 mb-1"><CheckCircle size={16} /> {t("Reward claimed")}</p>}
              <p className="text-xs uppercase tracking-widest text-white/70">{t("FINZ Sports Voucher")}</p>
              <h3 className="font-display text-2xl font-bold uppercase italic mt-1">{showVoucher.rewardName}</h3>
            </div>

            <div className="p-6 flex flex-col items-center gap-4">
              {/* marginSize: the white border scanners need. It is part of the image, so night mode can't darken it */}
              <div className={`w-full max-w-[272px] overflow-hidden rounded-2xl border-2 shadow-[0_18px_36px_-16px_rgba(16,16,20,.35)] ${showVoucher.status === "Active" ? "border-brand-primary" : "border-slate-200 opacity-30"}`}>
                <QRCodeSVG value={showVoucher.code} size={268} marginSize={4} level="M" className="block w-full h-auto" />
              </div>
              <p className="font-mono text-2xl font-bold tracking-[0.2em] text-slate-800">{showVoucher.code}</p>

              <span className={`text-xs font-bold px-3 py-1 rounded-full ${
                showVoucher.status === "Active" ? "bg-brand-dark text-white" : showVoucher.status === "Claimed" ? "bg-slate-200 text-slate-600" : "bg-red-100 text-red-600"
              }`}>
                {showVoucher.status === "Active" ? t("Ready to collect") : showVoucher.status === "Claimed" ? t("Collected {date}", { date: showVoucher.collectedOn ?? "" }) : t("Expired")}
              </span>

              <div className="w-full text-sm space-y-1.5 bg-slate-100 inset-3d rounded-xl p-4">
                {memberName && <div className="flex justify-between"><span className="text-slate-500">{t("Member")}</span><span className="font-medium text-slate-800">{memberName}</span></div>}
                <div className="flex justify-between"><span className="text-slate-500">{t("Claimed")}</span><span className="font-medium text-slate-800">{showVoucher.claimedOn}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">{t("Collect by")}</span><span className="font-medium text-slate-800">{showVoucher.expiresOn}</span></div>
              </div>

              {showVoucher.status === "Active" && (
                <p className="text-xs text-slate-500 text-center">
                  {t("Show this QR code or voucher code at the sport centre counter. Staff will scan it and hand over your reward. Each voucher can be used once.")}
                </p>
              )}
              <button onClick={() => setShowVoucher(null)} className={`${btn.primary} w-full font-bold`}>{t("Done")}</button>
            </div>
          </div>
        </div>
      )}
      {confirmDialog}
    </div>
  );
}
