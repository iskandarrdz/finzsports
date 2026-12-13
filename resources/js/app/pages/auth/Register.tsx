import { apiFetch } from "../../api";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { User, Mail, Phone, Lock, AlertCircle } from "lucide-react";
import { GoogleButton, OrDivider } from "../../components/GoogleButton";
import { t } from "../../i18n";

export default function Register() {
  const navigate = useNavigate();
  
  const [formData, setFormData] = useState({
    userFullName: "",
    username: "",
    userEmail: "",
    userPhone: "",
    password: "",
    confirmPassword: ""
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (formData.password !== formData.confirmPassword) {
      setError(t("Passwords do not match."));
      return;
    }

    setLoading(true);
    try {
      const response = await apiFetch("/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: formData.username,
          userFullName: formData.userFullName,
          userEmail: formData.userEmail,
          userPhone: formData.userPhone,
          password: formData.password
        }),
      });

      const data = await response.json();

      if (data.success && data.token) {
        // Signed in straight away; the pending page explains the email we just sent
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        navigate("/user/verify-email", { replace: true });
      } else if (data.success) {
        navigate("/");
      } else {
        // Laravel validation: show the first field error (e.g. "username has already been taken")
        const firstError = data.errors ? (Object.values(data.errors)[0] as string[])?.[0] : null;
        setError(firstError || data.message);
      }
    } catch (err) {
      setError(t("Failed to connect to the server."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sm:mx-auto w-full sm:w-full sm:max-w-md my-8">
      <div className="mb-6 text-center lg:text-left">
        <h2 className="font-display text-4xl font-bold uppercase italic text-brand-dark">
          {t("Create an Account")}
        </h2>
        <p className="mt-1 text-slate-500">
          {t("Join FINZ Sports")}
        </p>
      </div>

      <div className="bg-white py-8 px-4 shadow-xl shadow-slate-200/60 rounded-2xl sm:px-10 border border-slate-100">
        <GoogleButton label={t("Sign up with Google")} />
        <OrDivider text={t("or register with email")} />
        <form className="space-y-5" onSubmit={handleSubmit}>
          {error && (
            <div className="bg-red-50 text-red-600 p-3 rounded-lg flex items-center gap-2 text-sm font-medium">
              <AlertCircle size={16} />
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700">{t("Full Name")}</label>
            <div className="mt-1 relative rounded-md shadow-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <User size={18} />
              </div>
              <input type="text" name="userFullName" value={formData.userFullName} onChange={handleChange} required className="focus:ring-brand-primary focus:border-brand-primary block w-full pl-10 sm:text-sm border-slate-300 rounded-lg py-2.5 border" placeholder="Iskandar Dz" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">{t("Username")}</label>
            <div className="mt-1 relative rounded-md shadow-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <span className="text-slate-400 font-medium">@</span>
              </div>
              <input type="text" name="username" value={formData.username} onChange={handleChange} required className="focus:ring-brand-primary focus:border-brand-primary block w-full pl-10 sm:text-sm border-slate-300 rounded-lg py-2.5 border" placeholder="iskandarrdz" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">{t("Email")}</label>
            <div className="mt-1 relative rounded-md shadow-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Mail size={18} />
              </div>
              <input type="email" name="userEmail" value={formData.userEmail} onChange={handleChange} required className="focus:ring-brand-primary focus:border-brand-primary block w-full pl-10 sm:text-sm border-slate-300 rounded-lg py-2.5 border" placeholder="iskandarrdz@example.com" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">{t("Phone Number")}</label>
            <div className="mt-1 relative rounded-md shadow-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Phone size={18} />
              </div>
              <input type="tel" name="userPhone" value={formData.userPhone} onChange={handleChange} required className="focus:ring-brand-primary focus:border-brand-primary block w-full pl-10 sm:text-sm border-slate-300 rounded-lg py-2.5 border" placeholder="+60 12-345-6789" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">{t("Password")}</label>
            <div className="mt-1 relative rounded-md shadow-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Lock size={18} />
              </div>
              <input type="password" name="password" value={formData.password} onChange={handleChange} required className="focus:ring-brand-primary focus:border-brand-primary block w-full pl-10 sm:text-sm border-slate-300 rounded-lg py-2.5 border" placeholder="••••••••" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">{t("Confirm Password")}</label>
            <div className="mt-1 relative rounded-md shadow-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Lock size={18} />
              </div>
              <input type="password" name="confirmPassword" value={formData.confirmPassword} onChange={handleChange} required className="focus:ring-brand-primary focus:border-brand-primary block w-full pl-10 sm:text-sm border-slate-300 rounded-lg py-2.5 border" placeholder="••••••••" />
            </div>
          </div>

          <div className="flex gap-3 pt-2 flex-col sm:flex-row">
            <button type="button" onClick={() => setFormData({userFullName: "", username: "", userEmail: "", userPhone: "", password: "", confirmPassword: ""})} className="w-full flex justify-center py-2.5 px-4 border border-slate-300 rounded-lg shadow-sm text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-primary transition-colors">
              {t("Reset")}
            </button>
            <button type="submit" disabled={loading} className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-brand-primary hover:bg-brand-red-dark focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-primary transition-colors">
              {loading ? t("Registering...") : t("Register")}
            </button>
          </div>
        </form>

        <div className="mt-6 text-center">
          <Link to="/" className="font-medium text-brand-primary hover:text-brand-red-dark text-sm">
            {t("Already have an account? Log in")}
          </Link>
        </div>
      </div>
    </div>
  );
}