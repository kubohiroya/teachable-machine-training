// The class cards: colour dot, name, sample count, live recognition bar, and drag-to-reorder.
import { PALETTE } from '../core/constants';
import { state } from '../core/state';
import type { ClassItem, ClassPrediction } from '../core/types';
import { $, setStatus } from './dom';
import { placeDetail } from './layout';
import { refresh } from './refresh';
import { openSamples } from './samplesDialog';
import { t } from '../i18n';

export function renderClasses(): void {
  const box = $('classes');
  $('panelHome').appendChild($('samplesDlg'));   // keep the detail panel alive while the cards are rebuilt
  box.innerHTML = '';
  state.classes.forEach(c => {
    const div = document.createElement('div');
    div.className = 'klass';
    div.innerHTML = `<span class="grip" title="${t('classes.dragHint')}" aria-label="${t('classes.dragHint')}">⠿</span>`
      + '<button class="cbtn"><i class="dot"></i><span class="cname"></span><span class="ccount"></span></button>'
      + `<span class="cprob" aria-label="${t('classes.result')}"><span class="track"><span class="fill"></span></span><span class="pct">0%</span></span>`;
    const dot = div.querySelector<HTMLElement>('.dot');
    if (dot) dot.style.background = c.color;
    c.nameEl = div.querySelector<HTMLElement>('.cname') ?? undefined;
    c.counter = div.querySelector<HTMLElement>('.ccount') ?? undefined;
    c.pFill = div.querySelector<HTMLElement>('.cprob .fill') ?? undefined;
    c.pPct = div.querySelector<HTMLElement>('.cprob .pct') ?? undefined;
    div.querySelector('.cbtn')?.addEventListener('click', () => openSamples(c));
    const grip = div.querySelector<HTMLElement>('.grip');
    if (grip) attachDrag(grip, div, c);
    c.el = div;
    box.appendChild(div);
  });
  placeDetail();
  refresh();
}

export function addClass(): void {
  state.classes.push({
    name: t('classes.name', { n: state.classes.length + 1 }),
    samples: [],
    color: PALETTE[state.colorNext++ % PALETTE.length] ?? '#666'
  });
  renderClasses();
}

/** Recognition bars on the class cards, one per class. */
export function showBars(res: ClassPrediction[]): void {
  res.forEach(r => {
    const c = state.classes.find(x => x.name === r.className);
    if (!c || !c.pFill || !c.pPct) return;
    c.pFill.style.background = c.color;
    c.pFill.style.width = (r.probability * 100).toFixed(1) + '%';
    c.pPct.textContent = (r.probability * 100).toFixed(0) + '%';
  });
}

// Drag to reorder (pointer events, so it also works on iPhone and iPad Safari).
function attachDrag(grip: HTMLElement, div: HTMLElement, c: ClassItem): void {
  grip.addEventListener('pointerdown', e => {
    if (!e.isPrimary) return;
    e.preventDefault();
    const els = [...$('classes').children] as HTMLElement[];
    const from = state.classes.indexOf(c);
    const rects = els.map(el => el.getBoundingClientRect());
    const r0 = rects[from];
    if (!r0) return;
    const sx = e.clientX, sy = e.clientY;
    let target = from;
    let prev: HTMLElement | null = null;
    div.classList.add('dragging');
    grip.setPointerCapture(e.pointerId);

    const move = (ev: PointerEvent): void => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      div.style.transform = `translate(${dx}px, ${dy}px)`;
      // the card goes to the slot whose centre is nearest to the dragged card's centre
      const cx = r0.left + r0.width / 2 + dx, cy = r0.top + r0.height / 2 + dy;
      let best = from, bestD = Infinity;
      rects.forEach((r, i) => {
        const d = (r.left + r.width / 2 - cx) ** 2 + (r.top + r.height / 2 - cy) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      });
      if (best !== target || prev === null) {
        target = best;
        if (prev) prev.classList.remove('drop');
        prev = target !== from ? els[target] ?? null : null;
        if (prev) prev.classList.add('drop');
      }
    };
    const finish = (commit: boolean): void => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', cancel);
      div.classList.remove('dragging');
      div.style.transform = '';
      if (prev) prev.classList.remove('drop');
      if (commit && target !== from) {
        state.classes.splice(from, 1);
        state.classes.splice(target, 0, c);
        state.trained = false;   // the trained label order no longer matches
        renderClasses();
        setStatus(t('classes.reordered'));
      }
    };
    const up = (): void => finish(true);
    const cancel = (): void => finish(false);
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', cancel);
  });
}

