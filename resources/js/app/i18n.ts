import { Fragment, createElement, useEffect, useState, type ReactNode } from "react";
import { ms } from "./i18n/ms";

/**
 * Two languages: English (default) and Bahasa Melayu (Malaysia).
 *
 * The English text is the key: write  t("Book a Court")  and add the Malay line to i18n/ms.ts.
 * Missing Malay text falls back to the English, so nothing ever shows a raw key.
 * Placeholders: t("Step {n} of {total}", { n: 1, total: 2 }); use tr() when a placeholder is JSX.
 *
 * The choice is kept in localStorage ("finz-lang") and changed with EN / BM in the header. Changing it
 * re-renders the whole app (App.tsx keys the router on the language) and is sent to the API as
 * X-Locale, so server messages, emails and PDF receipts follow it too.
 */
export type Lang = "en" | "ms";

export const LANGUAGES: { code: Lang; name: string; native: string; flag: string }[] = [
  { code: "en", name: "English", native: "English", flag: "EN" },
  { code: "ms", name: "Malay", native: "Bahasa Melayu", flag: "BM" },
];

const KEY = "finz-lang";
const EVENT = "finz:lang";

function stored(): Lang | null {
  try {
    const l = localStorage.getItem(KEY);
    return l === "en" || l === "ms" ? l : null;
  } catch {
    return null;
  }
}

let current: Lang = stored() ?? "en";

export const getLang = (): Lang => current;

/** Intl locale for dates and numbers in the current language. */
export const locale = (): string => (current === "ms" ? "ms-MY" : "en-GB");

function apply(lang: Lang) {
  document.documentElement.lang = lang === "ms" ? "ms-MY" : "en";
}
apply(current);

export function setLang(lang: Lang) {
  if (lang === current) return;
  current = lang;
  try { localStorage.setItem(KEY, lang); } catch { /* private mode: still switch for this visit */ }
  apply(lang);
  window.dispatchEvent(new Event(EVENT));
}

/** The current language; the component re-renders when it changes (here or in another tab). */
export function useLang(): Lang {
  const [lang, setState] = useState<Lang>(current);
  useEffect(() => {
    const sync = () => setState(current);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY) return;
      const l = stored() ?? "en";
      if (l !== current) { current = l; apply(l); }
      sync();
    };
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", onStorage); };
  }, []);
  return lang;
}

type Vars = Record<string, string | number>;

const text = (en: string) => (current === "ms" ? ms[en] ?? en : en);

/** Translate an English UI string into the current language. */
export function t(en: string, vars?: Vars): string {
  const s = text(en);
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}

/** Singular / plural pick, then translate: tn(n, "{n} court", "{n} courts"). */
export function tn(n: number, one: string, other: string, vars?: Vars): string {
  return t(n === 1 ? one : other, { n, ...vars });
}

/** Like t(), but placeholders may be JSX: tr("Verify {email} to book.", { email: <b>{email}</b> }). */
export function tr(en: string, vars: Record<string, ReactNode>): ReactNode {
  return text(en)
    .split(/\{(\w+)\}/)
    .map((part, i) => createElement(Fragment, { key: i }, i % 2 ? (part in vars ? vars[part] : `{${part}}`) : part));
}
