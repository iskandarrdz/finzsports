import { useEffect, useState } from "react";

/**
 * Day / Night mode.
 * The choice is kept in localStorage ("finz-theme"). Until the member picks one, the app follows
 * the device setting (prefers-color-scheme). The `dark` class on <html> switches every colour in
 * styles/theme.css; resources/views/app.blade.php applies it before the first paint (no flash).
 */
export type Theme = "light" | "dark";

const KEY = "finz-theme";
const EVENT = "finz:theme";
const media = () => window.matchMedia("(prefers-color-scheme: dark)");

function stored(): Theme | null {
  try {
    const t = localStorage.getItem(KEY);
    return t === "light" || t === "dark" ? t : null;
  } catch {
    return null;
  }
}

export function currentTheme(): Theme {
  return stored() ?? (media().matches ? "dark" : "light");
}

function apply(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0E1014" : "#121216");
}

export function setTheme(theme: Theme) {
  try { localStorage.setItem(KEY, theme); } catch { /* private mode: still switch for this visit */ }
  apply(theme);
  window.dispatchEvent(new Event(EVENT));
}

/** [theme, toggle]: re-renders on change from any component, another tab, or the device setting. */
export function useTheme(): [Theme, () => void] {
  const [theme, setState] = useState<Theme>(currentTheme);

  useEffect(() => {
    const sync = () => { const t = currentTheme(); apply(t); setState(t); };
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) sync(); };
    const onSystem = () => { if (!stored()) sync(); };
    const mq = media();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", onStorage);
    mq.addEventListener("change", onSystem);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", onStorage);
      mq.removeEventListener("change", onSystem);
    };
  }, []);

  return [theme, () => setTheme(theme === "dark" ? "light" : "dark")];
}
