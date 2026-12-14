import { Link, useNavigate } from "react-router";
import { Mail, ArrowLeft } from "lucide-react";
import { t } from "../../i18n";

export default function ForgotPassword() {
  const navigate = useNavigate();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate("/");
  };

  return (
    <div className="sm:mx-auto sm:w-full sm:max-w-md">
      <div className="mb-6 text-center lg:text-left">
        <h2 className="font-display text-5xl font-bold uppercase italic text-brand-dark num-3d">
          {t("Reset Password")}
        </h2>
        <p className="mt-1 text-slate-500">
          {t("Enter your email address and we'll send you a link to reset your password.")}
        </p>
      </div>

      <div className="surface-3d bg-white py-8 px-5 rounded-3xl sm:px-10">
        <form className="space-y-6" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">
              {t("Email Address")}
            </label>
            <div className="mt-1 relative rounded-md shadow-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Mail size={18} />
              </div>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                className="w-full pl-10 pr-3.5 py-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-800 inset-shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/40 focus:border-brand-primary"
                placeholder="iskandardz@example.com"
              />
            </div>
          </div>

          <div>
            <button
              type="submit"
              className="btn-3d w-full flex justify-center py-3 px-4 rounded-xl font-display text-lg font-bold uppercase italic tracking-wide text-white bg-brand-primary hover:bg-brand-red-dark"
            >
              {t("Send Reset Link")}
            </button>
          </div>
        </form>

        <div className="mt-6 text-center">
          <Link to="/" className="inline-flex items-center gap-2 font-medium text-slate-600 hover:text-slate-900 text-sm">
            <ArrowLeft size={16} /> {t("Back to Login")}
          </Link>
        </div>
      </div>
    </div>
  );
}
