import { apiFetch } from "../../api";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Mail, Lock, AlertCircle } from "lucide-react";
import { GoogleButton, OrDivider, GOOGLE_ERRORS } from "../../components/GoogleButton";
import { t } from "../../i18n";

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
        // Save user session + Laravel API token in localStorage
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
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
      <div className="mb-6 text-center lg:text-left">
        <h2 className="font-display text-4xl font-bold uppercase italic text-brand-dark">{t("Welcome back")}</h2>
        <p className="mt-1 text-slate-500">
          {t("Sign in to book courts, join matches and collect rewards.")}
        </p>
      </div>

      <div className="bg-white py-8 px-4 shadow-xl shadow-slate-200/60 rounded-2xl sm:px-10 border border-slate-100">
        <GoogleButton />
        <OrDivider text={t("or sign in with email")} />
        <form className="space-y-6" onSubmit={handleSubmit}>
          {error && (
            <div className="bg-red-50 text-red-600 p-3 rounded-lg flex items-center gap-2 text-sm font-medium">
              <AlertCircle size={16} />
              {error}
            </div>
          )}
          
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">
              {t("Email or Username")}
            </label>
            <div className="mt-1 relative rounded-md shadow-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Mail size={18} />
              </div>
              <input
                id="email"
                name="login"
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                required
                className="focus:ring-brand-primary focus:border-brand-primary block w-full pl-10 sm:text-sm border-slate-300 rounded-lg py-2.5 border"
                placeholder={t("Enter your email or username")}
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">
              {t("Password")}
            </label>
            <div className="mt-1 relative rounded-md shadow-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Lock size={18} />
              </div>
              <input
                id="password"
                name="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                className="focus:ring-brand-primary focus:border-brand-primary block w-full pl-10 sm:text-sm border-slate-300 rounded-lg py-2.5 border"
                placeholder="••••••••"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <input
                id="remember-me"
                name="remember-me"
                type="checkbox"
                className="h-4 w-4 text-brand-primary focus:ring-brand-primary border-slate-300 rounded"
              />
              <label htmlFor="remember-me" className="ml-2 block text-sm text-slate-700">
                {t("Remember me")}
              </label>
            </div>

            <div className="text-sm">
              <Link to="/forgot-password" className="font-medium text-brand-primary hover:text-brand-red-dark">
                {t("Forgot your password?")}
              </Link>
            </div>
          </div>

          <div className="flex gap-3 flex-col sm:flex-row">
            <button
              type="button"
              className="w-full flex justify-center py-2.5 px-4 border border-slate-300 rounded-lg shadow-sm text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-primary transition-colors"
              onClick={() => { setError(""); setEmail(""); setPassword(""); }}
            >
              {t("Reset")}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-bold uppercase tracking-wide text-white bg-brand-primary hover:bg-brand-red-dark focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-primary transition-colors"
            >
              {loading ? t("Signing in...") : t("Sign in")}
            </button>
          </div>
        </form>

        <div className="mt-6">
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-2 bg-white text-slate-500">
                {t("Don't have an account?")}
              </span>
            </div>
          </div>

          <div className="mt-6">
            <Link
              to="/register"
              className="w-full flex justify-center py-2.5 px-4 border border-slate-300 rounded-lg shadow-sm text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-primary"
            >
              {t("Register now")}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}