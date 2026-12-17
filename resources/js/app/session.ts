/*
 * The sign-in on this device: Sanctum token + user in localStorage, and when the member was last active.
 * After IDLE_MINUTES without activity they are signed out (components/IdleLogout.tsx).
 * Every tab shares the same times, so being active in one tab keeps the others signed in.
 *
 * The server has its own, longer limit (config/sanctum.php "idle_timeout"). Keep it above PAYING_MINUTES.
 */
export const IDLE_MINUTES = 10;
export const WARNING_SECONDS = 60; // "Still there?" is shown this long before signing out
const PAYING_MINUTES = 35;         // Stripe holds the courts for about 30 minutes

const ACTIVE_KEY = "finz-active-at";
const PAYING_KEY = "finz-paying-until";

export const getToken = () => localStorage.getItem("token");

export function startSession(token: string, user: unknown) {
  localStorage.setItem("token", token);
  localStorage.setItem("user", JSON.stringify(user));
  localStorage.removeItem(PAYING_KEY);
  touchSession();
}

export function endSession() {
  ["token", "user", ACTIVE_KEY, PAYING_KEY].forEach((k) => localStorage.removeItem(k));
}

/** The member did something: start counting again. */
export function touchSession() {
  localStorage.setItem(ACTIVE_KEY, String(Date.now()));
}

/** Leaving for Stripe / the bank: don't sign out while the member is paying there. */
export function pauseForPayment() {
  localStorage.setItem(PAYING_KEY, String(Date.now() + PAYING_MINUTES * 60_000));
}

/** Back from Stripe: the normal limit applies again. */
export function resumeFromPayment() {
  localStorage.removeItem(PAYING_KEY);
  touchSession();
}

/** Seconds until the automatic sign-out (0 or less = time is up). */
export function secondsLeft(): number {
  const active = Number(localStorage.getItem(ACTIVE_KEY)) || Date.now(); // signed in before this feature existed
  const paying = Number(localStorage.getItem(PAYING_KEY)) || 0;
  return Math.ceil((Math.max(active + IDLE_MINUTES * 60_000, paying) - Date.now()) / 1000);
}
