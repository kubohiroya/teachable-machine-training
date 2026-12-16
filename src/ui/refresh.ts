// Brings every control that depends on the state up to date. Called after any change.
import { saveLocal } from '../core/storage';
import { state } from '../core/state';
import { $ } from './dom';
import { renderSamples } from './samplesDialog';
import { t } from '../i18n';

export function refresh(): void {
  state.classes.forEach(c => {
    if (c.nameEl) c.nameEl.textContent = c.name;
    if (c.counter) c.counter.textContent = t('classes.count', { n: c.samples.length });
  });
  const ready = state.classes.length >= 2 && state.classes.every(c => c.samples.length > 0);
  $<HTMLButtonElement>('trainBtn').disabled = !ready;
  $<HTMLButtonElement>('exportBtn').disabled = !state.trained;
  $<HTMLButtonElement>('previewBtn').disabled = !state.trained;
  if (!state.trained) state.previewOn = false;
  $('previewBtn').setAttribute('aria-pressed', String(state.previewOn));
  $('classes').classList.toggle('previewing', state.trained && state.previewOn);
  if (state.dlgClass && !$('samplesDlg').hidden) renderSamples();
  saveLocal();
}
