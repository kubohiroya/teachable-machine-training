// Preview panel beside the camera: one row per class with its confidence and a bar, shown while 「プレビュー」 is on.
import { state } from '../core/state';
import type { ClassPrediction } from '../core/types';
import { $ } from './dom';
import { t } from '../i18n';

let shownFor = '';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/** Shows the panel only while the preview is on, and rebuilds its rows when the classes change. */
export function syncPreviewPanel(): void {
  const panel = $('pvPanel');
  const on = state.trained && state.previewOn;
  panel.hidden = !on;
  if (!on) return;
  const sig = state.classes.map(c => `${c.name}\u0000${c.color}`).join('\u0001');
  if (sig === shownFor) return;
  shownFor = sig;
  const list = $('pvList');
  list.innerHTML = '';
  list.setAttribute('aria-label', t('classes.result'));
  state.classes.forEach(c => {
    const row = el('div', 'pv-row');
    const head = el('div', 'pv-head');
    const name = el('span', 'pv-name');
    const dot = el('i', 'dot');
    dot.style.background = c.color;
    const label = el('span', 'pv-label');
    label.textContent = c.name;
    name.append(dot, label);
    const pct = el('span', 'pv-pct');
    pct.textContent = '0%';
    head.append(name, pct);
    const track = el('div', 'pv-track');
    const fill = el('span', 'pv-fill');
    fill.style.background = c.color;
    track.append(fill);
    row.append(head, track);
    list.append(row);
    c.pFill = fill;
    c.pPct = pct;
  });
}

/** Updates the rows from one prediction (called for each frame while previewing). */
export function showBars(res: ClassPrediction[]): void {
  res.forEach(r => {
    const c = state.classes.find(x => x.name === r.className);
    if (!c || !c.pFill || !c.pPct) return;
    c.pFill.style.width = (r.probability * 100).toFixed(1) + '%';
    c.pPct.textContent = (r.probability * 100).toFixed(0) + '%';
  });
}
