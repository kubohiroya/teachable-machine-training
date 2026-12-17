// Preview panel beside the camera: one row per class with its confidence and a bar, shown while 「プレビュー」 is on.
import { PALETTE } from '../core/constants';
import { state } from '../core/state';
import type { ClassPrediction } from '../core/types';
import { $ } from './dom';
import { t } from '../i18n';

interface Row {
  name: string;
  fill: HTMLElement;
  pct: HTMLElement;
}

let rows: Row[] = [];
let shownFor = '';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/** The classes the preview shows: the trained ones, or else those of the loaded model. */
function previewClasses(): Array<{ name: string; color: string }> {
  if (state.trained) return state.classes.map(c => ({ name: c.name, color: c.color }));
  if (state.loaded) return state.loaded.labels.map((name, i) => ({ name, color: PALETTE[i % PALETTE.length] ?? '#666' }));
  return [];
}

/** Shows the panel only while the preview is on, and rebuilds its rows when the classes change. */
export function syncPreviewPanel(): void {
  const panel = $('pvPanel');
  const on = (state.trained || state.loaded !== null) && state.previewOn;
  panel.hidden = !on;
  if (!on) return;
  const classes = previewClasses();
  const sig = classes.map(c => `${c.name}\u0000${c.color}`).join('\u0001');
  if (sig === shownFor) return;
  shownFor = sig;
  const list = $('pvList');
  list.innerHTML = '';
  list.setAttribute('aria-label', t('classes.result'));
  rows = classes.map(c => {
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
    return { name: c.name, fill, pct };
  });
}

/** Updates the rows from one prediction (called for each frame while previewing). */
export function showBars(res: ClassPrediction[]): void {
  res.forEach(r => {
    const row = rows.find(x => x.name === r.className);
    if (!row) return;
    row.fill.style.width = (r.probability * 100).toFixed(1) + '%';
    row.pct.textContent = (r.probability * 100).toFixed(0) + '%';
  });
}
