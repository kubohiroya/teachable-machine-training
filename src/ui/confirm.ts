// Confirmation dialog. window.confirm is blocked in embedded viewers, so the page uses its own <dialog>.
import { state } from '../core/state';
import { $ } from './dom';

export function confirmAsk(text: string, fn: () => void): void {
  $('confirmText').textContent = text;
  state.confirmFn = fn;
  $<HTMLDialogElement>('confirmDlg').showModal();
}

export function initConfirm(): void {
  $('confirmNo').addEventListener('click', () => {
    state.confirmFn = null;
    $<HTMLDialogElement>('confirmDlg').close();
  });
  $('confirmYes').addEventListener('click', () => {
    const fn = state.confirmFn;
    state.confirmFn = null;
    $<HTMLDialogElement>('confirmDlg').close();
    if (fn) fn();
  });
}
