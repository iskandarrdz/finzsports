import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { MailCheck, RefreshCw, Send, ShieldCheck, CalendarDays, CreditCard, BellRing } from "lucide-react";
import { apiFetch } from "../../api";
import { Panel, Notice, btn, saveUser, useCurrentUser } from "../../components/brand";
import { cooldownLeft, refreshUser, rememberNext, takeNext } from "../../verification";
import { t, tr } from "../../i18n";

/** Shown after sign-up, and whenever an unverified member tries to book or pay. */
export default function VerifyEmail() {
  const user = useCurrentUser();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [wait, setWait] = useState(() => cooldownLeft(user?.verificationSentAt));
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "error" | "info"; message: string } | null>(null);

  useEffect(() => rememberNext(params.get("next")), [params]);

  // Resend countdown
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // Notice a verification done in another tab or on the phone
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === "visible") refreshUser(); }, 8000);
    return () => clearInterval(timer);
  }, []);

  // Verified (here, in another tab, or never needed): continue to where they were heading
  const verified = user?.emailVerified !== false;
  const left = useRef(false);
  useEffect(() => {
    if (verified && !left.current) { left.current = true; navigate(takeNext(user), { replace: true }); }
  }, [verified, user, navigate]);

  if (!user) return <Navigate to="/" replace />;
  if (verified) return null;

  const resend = async () => {
    setSending(true);
    setStatus(null);
    try {
      const res = await apiFetch("/email/verification-notification", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (data.alreadyVerified && data.user) {
        saveUser(data.user);
      } else if (res.ok) {
        setStatus({ type: "success", message: data.message });
        setWait(data.retryAfter ?? 60);
      } else if (res.status === 429) {
        setWait(Number(data.retryAfter ?? res.headers.get("Retry-After") ?? 60));
        setStatus({ type: "info", message: data.message || t("Too many requests. Please wait a little before trying again.") });
      } else {
        setStatus({ type: "error", message: data.message || t("Could not send the email. Please try again.") });
      }
    } catch {
      setStatus({ type: "error", message: t("Failed to connect to the server.") });
    } finally {
      setSending(false);
    }
  };

  const check = async () => {
    setChecking(true);
    const fresh = await refreshUser();
    setChecking(false);
    if (fresh?.emailVerified) navigate(takeNext(fresh), { replace: true });
    else setStatus({ type: "info", message: t("Not verified yet. Open the link in the email we sent you, then try again.") });
  };

  return (
    <div className="max-w-2xl mx-auto">
      <Panel bodyClassName="p-6 md:p-10">
        <div className="text-center">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center">
            <MailCheck size={32} />
          </div>
          <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-brand-primary">{t("Verification pending")}</p>
          <h2 className="font-display text-3xl md:text-4xl font-bold uppercase italic text-brand-dark mt-1">{t("Check your inbox")}</h2>
          <p className="mt-3 text-slate-600">
            {tr("We sent a verification link to {email}.", { email: <b className="text-brand-dark break-all">{user.userEmail}</b> })}{" "}
            {t("Open it to unlock court booking and payments.")}
          </p>
        </div>

        <ul className="mt-7 grid sm:grid-cols-3 gap-3 text-sm">
          {[
            { icon: CalendarDays, text: "Book courts" },
            { icon: CreditCard, text: "Pay by card or DuitNow" },
            { icon: BellRing, text: "Get receipts & reminders" },
          ].map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-2 rounded-xl bg-brand-cream px-3 py-2.5 text-slate-700">
              <Icon size={16} className="text-brand-primary shrink-0" /> {t(text)}
            </li>
          ))}
        </ul>

        {status && <Notice tone={status.type} className="mt-6">{status.message}</Notice>}

        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <button onClick={check} disabled={checking} className={`${btn.primary} flex-1`}>
            <ShieldCheck size={18} /> {checking ? t("Checking...") : t("I've verified my email")}
          </button>
          <button onClick={resend} disabled={sending || wait > 0} className={`${btn.ghost} flex-1`}>
            {sending ? <RefreshCw size={18} className="animate-spin" /> : <Send size={18} />}
            {wait > 0 ? t("Resend in {n}s", { n: wait }) : sending ? t("Sending...") : t("Resend verification email")}
          </button>
        </div>

        <p className="mt-6 text-sm text-slate-500 text-center">
          {t("Can't find it? Check your spam or promotions folder. The link expires after 60 minutes.")}<br />
          {tr("Wrong address? {link} and we'll send a new link.", { link: <Link to="/user/profile" className="font-semibold text-brand-primary hover:underline">{t("Update your email")}</Link> })}
        </p>
      </Panel>
    </div>
  );
}
