import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "./api";

export type FeedItem = {
  id: string;
  type: "booking" | "payment" | "match" | "rewards" | "reminder";
  title: string;
  message: string;
  at: string;   // ISO time
  link: string;
};

/*
 * The feed itself comes from the database (/api/notifications). Which items the member
 * has already read is a per-device preference, kept in localStorage.
 */
const READ_KEY = "notif_read";
const SEEN_KEY = "notif_seen_at";
const EVENT = "finz:notifications";

const readIds = (): string[] => { try { return JSON.parse(localStorage.getItem(READ_KEY) || "[]"); } catch { return []; } };
const seenAt = () => Number(localStorage.getItem(SEEN_KEY) || 0);

export function isRead(item: FeedItem) {
  return new Date(item.at).getTime() <= seenAt() || readIds().includes(item.id);
}

export function markRead(id: string) {
  try {
    localStorage.setItem(READ_KEY, JSON.stringify([...new Set([...readIds(), id])].slice(-300)));
  } catch { /* storage unavailable */ }
  window.dispatchEvent(new Event(EVENT));
}

export function markAllRead() {
  try {
    localStorage.setItem(SEEN_KEY, String(Date.now()));
    localStorage.setItem(READ_KEY, "[]");
  } catch { /* storage unavailable */ }
  window.dispatchEvent(new Event(EVENT));
}

/** Notification feed + unread count, refreshed when read state changes and every 2 minutes. */
export function useNotifications() {
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [, force] = useState(0);

  const load = useCallback(() => {
    apiFetch("/notifications")
      .then((r) => r.json())
      .then((d) => d.success && setItems(d.notifications))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 120_000);
    const rerender = () => force((n) => n + 1);
    window.addEventListener(EVENT, rerender);
    return () => { clearInterval(timer); window.removeEventListener(EVENT, rerender); };
  }, [load]);

  return { items, loading, unread: items.filter((i) => !isRead(i)).length, reload: load };
}
