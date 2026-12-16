import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Lock } from "lucide-react";
import { apiFetch } from "../../api";
import { Notice, btn, inputCls } from "../../components/brand";
import { t } from "../../i18n";

/** The link in the reset email lands here: /reset-password?token=...&email=... */
export default function ResetPassword() {
  const [params] = useSearchParams();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== confirmation) return setError(t("Passwords do not match."));

    setLoading(true);
    try {
      const res = await apiFetch("/reset-password", {
        method: "POST",
        body: JSON.stringify({ email: params.get("email"), token: params.get("token"), password, password_confirmation: confirmation }),
      });
      const data = await res.json();
      if (data.success) {
        // Every device was signed out, this one included
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        setDone(data.message);
      } else {
        const firstError = data.errors ? (Object.values(data.errors)[0] as string[])?.[0] : null;
        setError(res.status === 429 ? t("Too many requests. Please wait a little before trying again.") : firstError || data.message);
      }
    } catch {
      setError(t("Failed to connect to the server."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sm:mx-auto sm:w-full sm:max-w-md w-full">
      <h2 className="mb-6 text-center lg:text-left font-display text-5xl font-bold uppercase italic text-brand-dark num-3d">{t("New Password")}</h2>

      <div className="surface-3d bg-white py-8 px-5 rounded-3xl sm:px-10">
        {done ? (
          <div className="space-y-5">
            <Notice tone="success">{done}</Notice>
            <Link to="/" replace className={`${btn.primary} w-full py-3 font-display text-lg font-bold uppercase italic tracking-wide`}>{t("Sign in")}</Link>
          </div>
        ) : (
          <form className="space-y-5" onSubmit={handleSubmit}>
            {error && <Notice tone="error">{error}</Notice>}
            {[
              { label: t("New Password"), value: password, set: setPassword },
              { label: t("Confirm Password"), value: confirmation, set: setConfirmation },
            ].map((f) => (
              <label key={f.label} className="block">
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">{f.label}</span>
                <span className="relative block">
                  <Lock size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input type="password" value={f.value} onChange={(e) => f.set(e.target.value)} autoComplete="new-password" minLength={6} required
                    className={`${inputCls} pl-11 py-3`} placeholder="••••••••" />
                </span>
              </label>
            ))}
            <button type="submit" disabled={loading} className={`${btn.primary} w-full py-3 font-display text-lg font-bold uppercase italic tracking-wide`}>
              {loading ? t("Saving...") : t("Change Password")}
            </button>
            <p className="text-center text-sm"><Link to="/forgot-password" className="font-semibold text-brand-primary hover:text-brand-red-dark">{t("Request a new link")}</Link></p>
          </form>
        )}
      </div>
    </div>
  );
}
