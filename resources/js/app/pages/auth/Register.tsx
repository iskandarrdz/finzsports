import { apiFetch } from "../../api";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { User, Mail, Phone, Lock, AtSign } from "lucide-react";
import { GoogleButton, OrDivider } from "../../components/GoogleButton";
import { Notice, btn, inputCls } from "../../components/brand";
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

  const fields: { name: keyof typeof formData; label: string; icon: typeof User; type: string; placeholder: string; half?: boolean }[] = [
    { name: "userFullName", label: t("Full Name"), icon: User, type: "text", placeholder: "Iskandar Dz" },
    { name: "username", label: t("Username"), icon: AtSign, type: "text", placeholder: "iskandarrdz", half: true },
    { name: "userPhone", label: t("Phone Number"), icon: Phone, type: "tel", placeholder: "+60 12-345-6789", half: true },
    { name: "userEmail", label: t("Email"), icon: Mail, type: "email", placeholder: "iskandarrdz@example.com" },
    { name: "password", label: t("Password"), icon: Lock, type: "password", placeholder: "••••••••", half: true },
    { name: "confirmPassword", label: t("Confirm Password"), icon: Lock, type: "password", placeholder: "••••••••", half: true },
  ];

  return (
    <div className="sm:mx-auto w-full sm:max-w-lg my-8">
      <h2 className="mb-6 text-center lg:text-left font-display text-5xl font-bold uppercase italic text-brand-dark num-3d">{t("Create an Account")}</h2>

      <div className="surface-3d bg-white py-8 px-5 rounded-3xl sm:px-10">
        <GoogleButton label={t("Sign up with Google")} />
        <OrDivider text={t("or register with email")} />
        <form className="space-y-4" onSubmit={handleSubmit}>
          {error && <Notice tone="error">{error}</Notice>}

          <div className="grid sm:grid-cols-2 gap-4">
            {fields.map((f) => (
              <label key={f.name} className={`block ${f.half ? "" : "sm:col-span-2"}`}>
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">{f.label}</span>
                <span className="relative block">
                  <f.icon size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input type={f.type} name={f.name} value={formData[f.name]} onChange={handleChange} required
                    className={`${inputCls} pl-10`} placeholder={f.placeholder} />
                </span>
              </label>
            ))}
          </div>

          <button type="submit" disabled={loading} className={`${btn.primary} w-full py-3 mt-2 font-display text-lg font-bold uppercase italic tracking-wide`}>
            {loading ? t("Registering...") : t("Register")}
          </button>
        </form>

        <p className="mt-6 text-center text-sm">
          <Link to="/" className="font-semibold text-brand-primary hover:text-brand-red-dark">{t("Already have an account? Log in")}</Link>
        </p>
      </div>
    </div>
  );
}
