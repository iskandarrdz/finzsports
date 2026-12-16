import { useState } from "react";
import { Link } from "react-router";
import { Mail, ArrowLeft } from "lucide-react";
import { apiFetch } from "../../api";
import { Notice, btn, inputCls } from "../../components/brand";
import { t } from "../../i18n";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch("/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
      const data = await res.json();
      if (data.success) setSent(data.message);
      else setError(res.status === 429 ? t("Too many requests. Please wait a little before trying again.") : data.message);
    } catch {
      setError(t("Failed to connect to the server."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sm:mx-auto sm:w-full sm:max-w-md w-full">
      <h2 className="mb-6 text-center lg:text-left font-display text-5xl font-bold uppercase italic text-brand-dark num-3d">{t("Reset Password")}</h2>

      <div className="surface-3d bg-white py-8 px-5 rounded-3xl sm:px-10">
        {sent ? <Notice tone="success">{sent}</Notice> : (
          <form className="space-y-5" onSubmit={handleSubmit}>
            {error && <Notice tone="error">{error}</Notice>}
            <p className="text-sm text-slate-500">{t("Enter your email address and we'll send you a link to reset your password.")}</p>

            <label className="block">
              <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">{t("Email Address")}</span>
              <span className="relative block">
                <Mail size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required
                  className={`${inputCls} pl-11 py-3`} placeholder="iskandardz@example.com" />
              </span>
            </label>

            <button type="submit" disabled={loading} className={`${btn.primary} w-full py-3 font-display text-lg font-bold uppercase italic tracking-wide`}>
              {loading ? t("Sending...") : t("Send Reset Link")}
            </button>
          </form>
        )}

        <div className="mt-6 text-center">
          <Link to="/" className="inline-flex items-center gap-2 font-medium text-slate-600 hover:text-slate-900 text-sm">
            <ArrowLeft size={16} /> {t("Back to Login")}
          </Link>
        </div>
      </div>
    </div>
  );
}
