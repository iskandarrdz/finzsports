import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { apiFetch, signOutIdle } from "../api";
import { t } from "../i18n";
import { getToken, resumeFromPayment, secondsLeft, touchSession, WARNING_SECONDS } from "../session";

const ACTIVITY = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"] as const;
const SAVE_EVERY = 5_000;         // activity is saved at most this often
const PING_EVERY = 5 * 60_000;    // tells the server an active member is still here

/** Signs an inactive member out, with a warning first. Rendered by the member and staff layouts. */
export function IdleLogout() {
  const [left, setLeft] = useState<number | null>(null); // seconds on the warning, null = hidden
  const warning = useRef(false);

  useEffect(() => {
    let saved = 0;
    let pinged = Date.now();

    const check = () => {
      if (!getToken()) { window.location.replace("/"); return false; } // signed out in another tab
      const s = secondsLeft();
      if (s <= 0) { signOutIdle(); return false; }
      warning.current = s <= WARNING_SECONDS;
      setLeft(warning.current ? s : null);
      return true;
    };

    // Check before saving: moving the mouse after hours away (laptop asleep) must not revive the session.
    // While the warning is open only its button counts.
    const onActivity = () => {
      const now = Date.now();
      if (now - saved < SAVE_EVERY || !check() || warning.current) return;
      saved = now;
      touchSession();
      if (now - pinged > PING_EVERY) { pinged = now; apiFetch("/me").catch(() => {}); }
    };
    const onVisible = () => { if (document.visibilityState === "visible") check(); };
    const onPageShow = (e: PageTransitionEvent) => { if (e.persisted && secondsLeft() > 0) resumeFromPayment(); }; // Back button from Stripe

    if (check()) {
      if (window.location.pathname.startsWith("/user/payment/")) resumeFromPayment(); // success / cancelled
      else if (!warning.current) touchSession();
    }

    const timer = setInterval(check, 1000);
    ACTIVITY.forEach((e) => window.addEventListener(e, onActivity, { capture: true, passive: true }));
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      clearInterval(timer);
      ACTIVITY.forEach((e) => window.removeEventListener(e, onActivity, { capture: true }));
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  if (left === null) return null;

  const stay = () => {
    if (secondsLeft() <= 0) return signOutIdle();
    touchSession();
    warning.current = false;
    setLeft(null);
    apiFetch("/me").catch(() => {});
  };

  return (
    <div className="fixed inset-0 !m-0 z-[110] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" role="alertdialog" aria-modal="true" aria-labelledby="idle-title">
      <div className="bg-white modal-3d rounded-3xl max-w-md w-full overflow-hidden">
        <div className="h-1.5 bg-gradient-to-r from-brand-primary via-brand-primary to-brand-dark" />
        <div className="p-6 flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 chip-3d text-white bg-brand-primary"><Clock size={22} /></div>
          <div className="flex-1 min-w-0">
            <h3 id="idle-title" className="font-display text-2xl font-bold uppercase italic leading-tight text-brand-dark">{t("Still there?")}</h3>
            <p className="text-sm text-slate-600 mt-2">{t("You'll be signed out in {n} s because you've been inactive.", { n: left })}</p>
          </div>
        </div>
        <div className="px-6 pb-6 flex gap-3">
          <button onClick={() => signOutIdle("/")} className="btn-3d btn-3d-light flex-1 py-2.5 border border-slate-200 bg-white rounded-xl font-semibold text-slate-700">{t("Log Out")}</button>
          <button autoFocus onClick={stay} className="btn-3d flex-1 py-2.5 rounded-xl font-bold text-white bg-brand-primary hover:bg-brand-red-dark">{t("Stay signed in")}</button>
        </div>
      </div>
    </div>
  );
}
