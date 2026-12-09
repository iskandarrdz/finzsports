import { apiFetch } from "./api";
import { saveUser, type SessionUser } from "./components/brand";

/** Pages that start a booking or a payment: they need a verified email (the API enforces it too). */
const GATED = ["/user/booking", "/user/payment", "/user/matches/create"];
/** In-flight payments must always be able to finish or be cancelled. */
const ALWAYS_OPEN = ["/user/payment/success", "/user/payment/cancelled", "/user/payment/duitnow"];

export const VERIFY_PAGE = "/user/verify-email";
/** Where to continue after verifying (the page the member was trying to open). */
const NEXT_KEY = "verifyNext";

/** Seconds between two verification emails (User::VERIFICATION_COOLDOWN on the server). */
export const RESEND_COOLDOWN = 60;

export const isUnverified = (user: SessionUser | null) => user?.emailVerified === false;

export function needsVerifiedEmail(path: string) {
  return GATED.some((p) => path === p || path.startsWith(p + "/")) && !ALWAYS_OPEN.some((p) => path.startsWith(p));
}

export function rememberNext(path: string | null) {
  try {
    if (path && path.startsWith("/user/") && path !== VERIFY_PAGE) localStorage.setItem(NEXT_KEY, path);
  } catch { /* storage unavailable */ }
}

/** The page to land on once verified: where they were heading, else their dashboard. */
export function takeNext(user: SessionUser | null): string {
  let next: string | null = null;
  try { next = localStorage.getItem(NEXT_KEY); localStorage.removeItem(NEXT_KEY); } catch { /* ignore */ }
  if (user?.userRole === "Admin") return "/admin/dashboard";
  return next || "/user/dashboard";
}

/** Reloads the signed-in user from the API (e.g. after clicking the link in another tab). */
export async function refreshUser(): Promise<SessionUser | null> {
  if (!localStorage.getItem("token")) return null;
  try {
    const d = await (await apiFetch("/me")).json();
    if (d.success && d.user) { saveUser(d.user); return d.user; }
  } catch { /* offline */ }
  return null;
}

/** Seconds left before "Resend" may be pressed again, from the last send time. */
export function cooldownLeft(sentAt?: string | null) {
  if (!sentAt) return 0;
  const elapsed = (Date.now() - new Date(sentAt).getTime()) / 1000;
  return Math.max(0, Math.ceil(RESEND_COOLDOWN - elapsed));
}
