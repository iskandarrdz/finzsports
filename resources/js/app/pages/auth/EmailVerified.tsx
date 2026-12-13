import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { CheckCircle2, AlertCircle, ArrowRight } from "lucide-react";
import { refreshUser, takeNext, VERIFY_PAGE } from "../../verification";
import { t } from "../../i18n";

const RESULTS = {
  success: { ok: true, title: "Email verified!", text: "Thanks for confirming your email. You can now book courts and pay online." },
  already: { ok: true, title: "Already verified", text: "This email address was verified before. You're all set." },
  expired: { ok: false, title: "Link expired", text: "This verification link is invalid or has expired. Request a new one and use the latest email." },
  invalid: { ok: false, title: "Link not valid", text: "This link doesn't match your account's current email address. Request a new verification email." },
} as const;

/** Landing page for the link in the verification email (/email/verified?status=...). */
export default function EmailVerified() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const result = RESULTS[(params.get("status") as keyof typeof RESULTS) ?? "expired"] ?? RESULTS.expired;
  const signedIn = !!localStorage.getItem("token");
  const [next, setNext] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(4);

  // Signed in on this browser: refresh the stored user and continue where they were heading
  useEffect(() => {
    if (!signedIn || !result.ok) return;
    refreshUser().then((u) => setNext(takeNext(u)));
  }, [signedIn, result.ok]);

  useEffect(() => {
    if (!next) return;
    if (seconds <= 0) { navigate(next, { replace: true }); return; }
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [next, seconds, navigate]);

  const Icon = result.ok ? CheckCircle2 : AlertCircle;
  const action = result.ok
    ? signedIn ? { to: next ?? "/user/dashboard", label: "Continue" } : { to: "/", label: "Sign in to continue" }
    : signedIn ? { to: VERIFY_PAGE, label: "Send a new link" } : { to: "/", label: "Sign in to get a new link" };

  return (
    <div className="sm:mx-auto sm:w-full sm:max-w-md w-full">
      <div className="bg-white py-10 px-6 shadow-xl shadow-slate-200/60 rounded-2xl sm:px-10 border border-slate-100 text-center">
        <div className={`mx-auto w-16 h-16 rounded-2xl flex items-center justify-center ${result.ok ? "bg-brand-dark text-white" : "bg-red-50 text-brand-primary"}`}>
          <Icon size={32} />
        </div>
        <h2 className="mt-5 font-display text-3xl font-bold uppercase italic text-brand-dark">{t(result.title)}</h2>
        <p className="mt-2 text-slate-500">{t(result.text)}</p>

        <Link to={action.to} replace className="mt-7 w-full inline-flex justify-center items-center gap-2 py-2.5 px-4 rounded-lg text-sm font-bold uppercase tracking-wide text-white bg-brand-primary hover:bg-brand-red-dark">
          {t(action.label)} <ArrowRight size={16} />
        </Link>
        {next && <p className="mt-3 text-xs text-slate-400">{t("Taking you there in {n}s…", { n: seconds })}</p>}
      </div>
    </div>
  );
}
