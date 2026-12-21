// The images of the latest capture, each with its skeleton, in a row under the camera.
// Shown during and after a capture (also when the sample list is hidden by a profile); a new capture replaces it.
import { state } from '../core/state';
import type { ClassItem, Sample } from '../core/types';
import { $ } from './dom';
import { drawThumb } from './thumbs';
import { t } from '../i18n';

const THUMB = 160;   // canvas pixels; shown smaller by CSS
let cls: ClassItem | null = null;
let shown: Sample[] = [];

function updateHead(): void {
  if (!cls) return;
  $('capDot').style.background = cls.color;
  $('capTitle').textContent = t('capture.title', { name: cls.name, n: shown.length });
}

function tile(s: Sample): HTMLElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = THUMB;
  drawThumb(cv, s.kp, s.img);
  return cv;
}

/** A capture into this class starts: the strip is emptied and shown. */
export function beginCaptureStrip(c: ClassItem): void {
  cls = c;
  shown = [];
  $('capList').innerHTML = '';
  $('capStrip').hidden = false;
  updateHead();
}

/** A sample was taken: add its image to the end of the strip and keep it in view. */
export function addToCaptureStrip(s: Sample): void {
  if (!cls) return;
  shown.push(s);
  const list = $('capList');
  list.appendChild(tile(s));
  list.scrollLeft = list.scrollWidth;
  updateHead();
}

export function hideCaptureStrip(): void {
  cls = null;
  shown = [];
  $('capList').innerHTML = '';
  $('capStrip').hidden = true;
}

/** Drops images whose sample (or class) was deleted; hides the strip when none are left. */
export function syncCaptureStrip(): void {
  if (!cls) return;
  if (!state.classes.includes(cls)) { hideCaptureStrip(); return; }
  const kept = shown.filter(s => cls?.samples.includes(s));
  if (kept.length !== shown.length) {
    shown = kept;
    const list = $('capList');
    list.innerHTML = '';
    kept.forEach(s => list.appendChild(tile(s)));
  }
  if (shown.length === 0 && !state.recording) { hideCaptureStrip(); return; }
  updateHead();
}

export function initCaptureStrip(): void {
  $('capClose').addEventListener('click', hideCaptureStrip);
}
