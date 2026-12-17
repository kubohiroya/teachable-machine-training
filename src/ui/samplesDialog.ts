// The class detail panel: rename, capture, review and delete samples. Non-modal, so the camera stays visible.
import { state } from '../core/state';
import type { ClassItem, Sample } from '../core/types';
import { $ } from './dom';
import { placeDetail } from './layout';
import { refresh } from './refresh';
import { drawThumb } from './thumbs';
import { confirmAsk } from './confirm';
import { renderClasses } from './classList';
import { stopRec } from '../app/recording';
import { modelName } from '../app/exporter';
import { deleteSavedModel, listSavedModels } from '../core/savedModels';
import { renderSavedList } from './savedDialog';
import { t, locale } from '../i18n';

export function openSamples(c: ClassItem): void {
  if (state.dlgClass === c && !$('samplesDlg').hidden) { closeDlg(); return; }   // second tap closes it
  state.dlgClass = c;
  state.selected = new Set();
  $('dlgNameInput').hidden = true;
  $('dlgName').hidden = false;
  placeDetail();
  renderSamples();
  $('samplesDlg').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

export function closeDlg(): void {
  if (state.recording) stopRec();
  state.dlgClass = null;
  placeDetail();
}

/** The last picked sample, drawn over the camera panel with its capture time. */
export function showSampleOverlay(s: Sample): void {
  state.lastPicked = s;
  const cv = $<HTMLCanvasElement>('sampleView');
  cv.width = cv.height = 360;
  drawThumb(cv, s.kp, s.img);
  cv.hidden = false;
  const at = $('sampleAt');
  // samples recorded before times were kept have no time, so no label
  at.textContent = s.at
    ? new Date(s.at).toLocaleString(locale(), { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : '';
  at.hidden = !s.at;
}

export function hideSampleOverlay(): void {
  state.lastPicked = null;
  $('sampleView').hidden = true;
  $('sampleAt').hidden = true;
}

export function renderSamples(): void {
  const c = state.dlgClass;
  if (!c || !state.classes.includes(c)) { closeDlg(); return; }
  if (state.lastPicked && !c.samples.includes(state.lastPicked)) hideSampleOverlay();
  $('dlgName').textContent = c.name;
  $('dlgDot').style.background = c.color;
  const total = c.samples.length;
  const n = state.selected.size;
  $('dlgEmpty').hidden = total > 0;
  $<HTMLButtonElement>('dlgDelSel').disabled = n === 0;
  $<HTMLButtonElement>('dlgDeselect').disabled = n === 0;
  $<HTMLButtonElement>('dlgSelectAll').disabled = total === 0 || n === total;
  $<HTMLButtonElement>('dlgClearAll').disabled = total === 0;
  renderSelCount();
  const grid = $('dlgGrid');
  grid.innerHTML = '';
  c.samples.forEach(s => {
    const tile = document.createElement('div');
    tile.className = 'thumb';
    const cv = document.createElement('canvas');
    cv.width = 220; cv.height = 220;
    drawThumb(cv, s.kp, s.img);
    const mark = document.createElement('span');
    mark.className = 'mark';
    mark.textContent = '✓';
    tile.classList.toggle('sel', state.selected.has(s));
    tile.addEventListener('click', () => {
      if (state.selected.has(s)) {
        state.selected.delete(s);
        if (state.lastPicked === s) hideSampleOverlay();
      } else {
        state.selected.add(s);
        showSampleOverlay(s);
      }
      tile.classList.toggle('sel', state.selected.has(s));
      renderSelCount();
    });
    tile.appendChild(cv);
    tile.appendChild(mark);
    grid.appendChild(tile);
  });
}

function renderSelCount(): void {
  const c = state.dlgClass;
  const n = state.selected.size;
  const total = c ? c.samples.length : 0;
  $('dlgCount').textContent = n ? t('dlg.countSelected', { n, total }) : t('dlg.count', { total });
  $<HTMLButtonElement>('dlgDelSel').disabled = n === 0;
  $<HTMLButtonElement>('dlgDeselect').disabled = n === 0;
  $<HTMLButtonElement>('dlgSelectAll').disabled = total === 0 || n === total;
}

/** Rename inline: ✏️ turns the name into an input; Enter or blur saves, Escape cancels. */
function startRename(): void {
  const c = state.dlgClass;
  if (!c) return;
  const inp = $<HTMLInputElement>('dlgNameInput');
  inp.value = c.name;
  inp.hidden = false;
  $('dlgName').hidden = true;
  inp.focus();
  inp.select();
}

function endRename(commit: boolean): void {
  const inp = $<HTMLInputElement>('dlgNameInput');
  const c = state.dlgClass;
  if (inp.hidden) return;
  inp.hidden = true;
  $('dlgName').hidden = false;
  if (commit && c) {
    const v = inp.value.trim();
    if (v && v !== c.name) { c.name = v; state.trained = false; }   // labels in the model use the old name
  }
  refresh();
}

export function initSamplesDialog(): void {
  $('dlgClose').addEventListener('click', closeDlg);
  $('dlgSelectAll').addEventListener('click', () => {
    const c = state.dlgClass;
    if (!c) return;
    c.samples.forEach(s => state.selected.add(s));
    document.querySelectorAll('#dlgGrid .thumb').forEach(tile => tile.classList.add('sel'));
    renderSelCount();
  });
  $('dlgDeselect').addEventListener('click', () => {
    state.selected = new Set();
    document.querySelectorAll('#dlgGrid .thumb').forEach(tile => tile.classList.remove('sel'));
    renderSelCount();
  });
  $('dlgDelSel').addEventListener('click', () => {
    const c = state.dlgClass;
    if (!c || state.selected.size === 0) return;
    const n = state.selected.size;
    confirmAsk(t('dlg.deleteSelectedAsk', { n }), () => {
      c.samples = c.samples.filter(s => !state.selected.has(s));
      state.selected = new Set();
      state.trained = false;
      refresh();
    });
  });
  $('dlgClearAll').addEventListener('click', async () => {
    const c = state.dlgClass;
    if (!c) return;
    // the saved model under the current 「モデル名」 is out of date once samples are gone, so it is deleted too
    const name = modelName();
    const hasModel = (await listSavedModels()).some(m => m.name === name);
    const text = t('dlg.deleteAllAsk', { n: c.samples.length, name: c.name }) +
      (hasModel ? t('dlg.deleteModelAlso', { model: name }) : '');
    confirmAsk(text, async () => {
      c.samples = [];
      state.selected = new Set();
      state.trained = false;
      if (hasModel) await deleteSavedModel(name);
      refresh();
      void renderSavedList();
    });
  });
  $('dlgDelClass').addEventListener('click', () => {
    const c = state.dlgClass;
    if (!c) return;
    confirmAsk(t('dlg.deleteClassAsk', { name: c.name }), () => {
      if (state.recording === c) stopRec();
      state.classes = state.classes.filter(x => x !== c);
      state.trained = false;
      state.dlgClass = null;
      renderClasses();
    });
  });
  $('dlgRename').addEventListener('click', startRename);
  const nameInput = $<HTMLInputElement>('dlgNameInput');
  nameInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); endRename(true); }
    else if (e.key === 'Escape') { e.preventDefault(); endRename(false); }
  });
  nameInput.addEventListener('blur', () => endRename(true));
}
