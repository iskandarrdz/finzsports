// The React app is served by Laravel itself, so the API is on the same origin (routes/api.php).
// Override with VITE_API_URL in the Laravel .env if the API ever lives elsewhere.
import { getLang } from "./i18n";
import { endSession, getToken } from "./session";

export const API_URL: string = import.meta.env.VITE_API_URL ?? "/api";

/**
 * fetch() wrapper for the Laravel API: sends JSON and the Sanctum login token.
 * If the token is no longer valid (401), clears the session and returns to the login page.
 */
export async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const token = getToken();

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

  // Only if this is still the current sign-in, not a late answer for one that already ended
  if (response.status === 401 && token && token === getToken()) {
    endSession();
    window.location.href = "/?signed_out=expired";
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

/** Inactive too long: revoke the token on the server, forget it here and go to the login page. */
export function signOutIdle(to = "/?signed_out=idle") {
  const token = getToken();
  if (token) {
    // keepalive: still sent while the page is leaving. If it fails, the server's own idle limit ends the token.
    fetch(`${API_URL}/logout`, { method: "POST", keepalive: true, headers: { Accept: "application/json", Authorization: `Bearer ${token}` } }).catch(() => {});
  }
  endSession();
  window.location.replace(to);
}
