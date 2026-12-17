// The theme button for the standalone pages (image, audio): 自動 → ライト → ダーク. Same storage key as the pose page,
// so the choice is shared between the pages of this site.
const KEY = 'webkit-pose-teach-theme';
const ORDER = ['auto', 'light', 'dark'] as const;
const LABEL: Record<(typeof ORDER)[number], string> = { auto: '🌓 自動', light: '☀️ ライト', dark: '🌙 ダーク' };

type Choice = (typeof ORDER)[number];

function stored(): Choice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

function apply(button: HTMLButtonElement, choice: Choice): void {
  // CSS does the work: no attribute means "follow the system" (prefers-color-scheme).
  if (choice === 'auto') delete document.documentElement.dataset['theme'];
  else document.documentElement.dataset['theme'] = choice;
  button.textContent = LABEL[choice];
  button.setAttribute('aria-label', '表示の切り替え');
}

export function initThemeToggle(button: HTMLButtonElement): void {
  let choice = stored();
  apply(button, choice);
  button.addEventListener('click', () => {
    choice = ORDER[(ORDER.indexOf(choice) + 1) % ORDER.length] ?? 'auto';
    try {
      if (choice === 'auto') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, choice);
    } catch {
      // private mode: the choice lasts until reload
    }
    apply(button, choice);
  });
}
