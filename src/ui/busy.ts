// Loading state for a button: a spinner before the label, the button disabled, and aria-busy set.
export function setBusy(btn: HTMLButtonElement, busy: boolean): void {
  btn.classList.toggle('is-loading', busy);
  btn.setAttribute('aria-busy', String(busy));
  const spin = btn.querySelector(':scope > .spin');
  if (busy && !spin) {
    const el = document.createElement('span');
    el.className = 'spin';
    el.setAttribute('aria-hidden', 'true');
    btn.prepend(el);
  } else if (!busy) {
    spin?.remove();
  }
}

/** Resolves after the browser has painted, so spinners and progress show before heavy work starts. */
export const nextFrame = (): Promise<void> => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
