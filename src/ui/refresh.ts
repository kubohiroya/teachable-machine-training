// Brings every control that depends on the state up to date. Called after any change.
import { saveLocal } from '../core/storage';
import { state } from '../core/state';
import { $ } from './dom';
import { renderSamples } from './samplesDialog';
import { syncPreviewPanel } from './previewPanel';
import { t } from '../i18n';

export function refresh(): void {
  state.classes.forEach(c => {
    if (c.nameEl) c.nameEl.textContent = c.name;
    if (c.counter) c.counter.textContent = t('classes.count', { n: c.samples.length });
  });
  // TM Pose reserves at least one validation example from each class.
  const ready = state.classes.length >= 2 && state.classes.every(c => c.samples.length >= 2);
  const trainBtn = $<HTMLButtonElement>('trainBtn');
  trainBtn.disabled = !ready || trainBtn.getAttribute('aria-busy') === 'true';
  $<HTMLButtonElement>('exportBtn').disabled = !state.trained;
  const canPreview = state.trained || state.loaded !== null;
  $<HTMLButtonElement>('previewBtn').disabled = !canPreview;
  if (!canPreview) state.previewOn = false;
  $('previewBtn').setAttribute('aria-pressed', String(state.previewOn));
  syncPreviewPanel();
  if (state.dlgClass && !$('samplesDlg').hidden) renderSamples();
  saveLocal();
}
