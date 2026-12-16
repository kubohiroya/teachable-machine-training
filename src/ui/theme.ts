// Light, dark or automatic (follows the system setting). The choice is stored in this browser.
import { $ } from './dom';
import { t } from '../i18n';

export type ThemeChoice = 'auto' | 'light' | 'dark';

const KEY = 'webkit-pose-teach-theme';
const ORDER: ThemeChoice[] = ['auto', 'light', 'dark'];

function stored(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

function apply(choice: ThemeChoice): void {
  // CSS does the work: no attribute means "follow the system" (prefers-color-scheme).
  if (choice === 'auto') delete document.documentElement.dataset['theme'];
  else document.documentElement.dataset['theme'] = choice;
  $('themeBtn').textContent = t(`theme.${choice}`);
  $('themeBtn').setAttribute('aria-label', t('theme.label'));
}

export function initTheme(): void {
  let choice = stored();
  apply(choice);
  $('themeBtn').addEventListener('click', () => {
    choice = ORDER[(ORDER.indexOf(choice) + 1) % ORDER.length] ?? 'auto';
    try {
      if (choice === 'auto') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, choice);
    } catch {
      // private mode: the choice lasts until reload
    }
    apply(choice);
  });
}
