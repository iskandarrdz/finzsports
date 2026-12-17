import { apiFetch } from "../../api";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Mail, Lock } from "lucide-react";
import { GoogleButton, OrDivider, GOOGLE_ERRORS } from "../../components/GoogleButton";
import { Notice, btn, inputCls } from "../../components/brand";
import { t } from "../../i18n";
import { IDLE_MINUTES, startSession } from "../../session";

export default function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // A failed "Continue with Google" comes back as /?oauth_error=<code>
  const [error, setError] = useState(() => {
    const code = params.get("oauth_error");
    return code ? t(GOOGLE_ERRORS[code] ?? GOOGLE_ERRORS.failed) : "";
  });
  const [loading, setLoading] = useState(false);
  const signedOut = params.get("signed_out"); // idle = automatic log out, expired = the server ended the session

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await apiFetch("/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login: email, password: password }), // email or username
      });

      const data = await response.json();

      if (data.success) {
        startSession(data.token, data.user);
        // One login for everyone: staff go straight to the admin portal
        navigate(data.user?.userRole === "Admin" ? "/admin/dashboard" : "/user/dashboard");
      } else {
        setError(data.message || t("Invalid credentials. Please try again."));
      }
    } catch (err) {
      setError(t("Failed to connect to the server."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sm:mx-auto sm:w-full sm:max-w-md w-full">
      <h2 className="mb-6 text-center lg:text-left font-display text-5xl font-bold uppercase italic text-brand-dark num-3d">{t("Welcome back")}</h2>

      <div className="surface-3d bg-white py-8 px-5 rounded-3xl sm:px-10">
        <GoogleButton />
        <OrDivider text={t("or sign in with email")} />
        <form className="space-y-5" onSubmit={handleSubmit}>
          {error && <Notice tone="error">{error}</Notice>}
          {!error && signedOut && (
            <Notice tone="info">
              {signedOut === "idle"
                ? t("You were signed out after {n} minutes of inactivity.", { n: IDLE_MINUTES })
                : t("Your session has ended. Please sign in again.")}
            </Notice>
          )}

          <label className="block">
            <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">{t("Email or Username")}</span>
            <span className="relative block">
              <Mail size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input id="email" name="login" type="text" value={email} onChange={(e) => setEmail(e.target.value)}
                autoComplete="username" autoCapitalize="none" required
                className={`${inputCls} pl-11 py-3`} placeholder={t("Enter your email or username")} />
            </span>
          </label>

          <label className="block">
            <span className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">{t("Password")}</span>
              <Link to="/forgot-password" className="text-xs font-semibold text-brand-primary hover:text-brand-red-dark">{t("Forgot your password?")}</Link>
            </span>
            <span className="relative block">
              <Lock size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input id="password" name="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password" required className={`${inputCls} pl-11 py-3`} placeholder="••••••••" />
            </span>
          </label>

          <button type="submit" disabled={loading} className={`${btn.primary} w-full py-3 font-display text-lg font-bold uppercase italic tracking-wide`}>
            {loading ? t("Signing in...") : t("Sign in")}
          </button>
        </form>

        <p className="mt-7 text-center text-sm text-slate-500">
          {t("Don't have an account?")}{" "}
          <Link to="/register" className="font-semibold text-brand-primary hover:text-brand-red-dark">{t("Register now")}</Link>
        </p>
      </div>
    </div>
  );
}
