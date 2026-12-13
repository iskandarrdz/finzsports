import { useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { API_URL } from "../../api";
import { Spinner } from "../../components/brand";
import { t } from "../../i18n";

/**
 * Google sends the member back to Laravel, which redirects here with a one-time code in the URL
 * fragment (#code=...). We swap it for the normal API token, then route them like the login page.
 */
export default function GoogleComplete() {
  const navigate = useNavigate();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;

    const code = new URLSearchParams(window.location.hash.slice(1)).get("code");
    window.history.replaceState(null, "", window.location.pathname); // drop the code from the address bar
    if (!code) { navigate("/?oauth_error=failed", { replace: true }); return; }

    fetch(`${API_URL}/auth/google/exchange`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (!data.success) { navigate("/?oauth_error=expired", { replace: true }); return; }
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        const to = data.user?.userRole === "Admin" ? "/admin/dashboard"
          : data.user?.emailVerified === false ? "/user/verify-email"
          : "/user/dashboard";
        navigate(to, { replace: true });
      })
      .catch(() => navigate("/?oauth_error=failed", { replace: true }));
  }, [navigate]);

  return <Spinner label={t("Signing you in with Google...")} />;
}
