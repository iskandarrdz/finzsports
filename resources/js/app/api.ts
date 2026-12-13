// The React app is served by Laravel itself, so the API is on the same origin (routes/api.php).
// Override with VITE_API_URL in the Laravel .env if the API ever lives elsewhere.
import { getLang } from "./i18n";

export const API_URL: string = import.meta.env.VITE_API_URL ?? "/api";

/**
 * fetch() wrapper for the Laravel API: sends JSON and the Sanctum login token.
 * If the token is missing/expired (401), clears the session and returns to the login page.
 */
export async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const token = localStorage.getItem("token");

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "X-Locale": getLang(), // server messages, emails and receipts in the member's language
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (response.status === 401 && token) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/";
  }

  // Booking/payment refused because the email isn't verified yet -> the verification page
  if (response.status === 403 && token) {
    response.clone().json().then((d) => {
      if (d?.code === "email_unverified" && !window.location.pathname.startsWith("/user/verify-email")) {
        window.location.href = `/user/verify-email?next=${encodeURIComponent(window.location.pathname)}`;
      }
    }).catch(() => {});
  }

  return response;
}
