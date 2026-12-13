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
        <h2 className="font-display text-4xl font-bold uppercase italic text-brand-dark">
          {t("Reset Password")}
        </h2>
        <p className="mt-1 text-slate-500">
          {t("Enter your email address and we'll send you a link to reset your password.")}
        </p>
      </div>

      <div className="bg-white py-8 px-4 shadow-xl shadow-slate-200/60 rounded-2xl sm:px-10 border border-slate-100">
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
                className="focus:ring-brand-primary focus:border-brand-primary block w-full pl-10 sm:text-sm border-slate-300 rounded-lg py-2.5 border"
                placeholder="iskandardz@example.com"
              />
            </div>
          </div>

          <div>
            <button
              type="submit"
              className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-brand-primary hover:bg-brand-red-dark focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-primary"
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
