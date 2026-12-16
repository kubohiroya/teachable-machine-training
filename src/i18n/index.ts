// Language follows the browser: the first language in navigator.languages that is Japanese or English wins.
import { en } from './en';
import { ja } from './ja';

export type MessageKey = keyof typeof ja;
export type Lang = 'ja' | 'en';

const dictionaries: Record<Lang, Record<MessageKey, string>> = { ja, en };

export function detectLang(): Lang {
  for (const l of navigator.languages ?? [navigator.language]) {
    const s = l.toLowerCase();
    if (s.startsWith('ja')) return 'ja';
    if (s.startsWith('en')) return 'en';
  }
  return 'en';
}

export const lang: Lang = detectLang();

/** Message text. `{name}` placeholders are replaced from `vars`. */
export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  let s = dictionaries[lang][key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Locale for dates and numbers that follow the page language. */
export function locale(): string {
  return lang === 'ja' ? 'ja-JP' : 'en-US';
}

/**
 * Fills static text in the HTML: data-i18n (text), data-i18n-title, data-i18n-aria-label
 * and data-i18n-placeholder (attributes). Also sets <html lang>.
 */
export function applyStaticText(root: ParentNode = document): void {
  document.documentElement.lang = lang;
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset['i18n'] as MessageKey);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach(el => {
    el.title = t(el.dataset['i18nTitle'] as MessageKey);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-aria-label]').forEach(el => {
    el.setAttribute('aria-label', t(el.dataset['i18nAriaLabel'] as MessageKey));
  });
  root.querySelectorAll<HTMLInputElement>('[data-i18n-placeholder]').forEach(el => {
    el.placeholder = t(el.dataset['i18nPlaceholder'] as MessageKey);
  });
}
