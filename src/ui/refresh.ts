// Brings every control that depends on the state up to date. Called after any change.
import { saveLocal } from '../core/storage';
import { state } from '../core/state';
import { $ } from './dom';
import { renderSamples } from './samplesDialog';
import { syncPreviewPanel } from './previewPanel';
import { syncCaptureStrip } from './captureStrip';
import { t } from '../i18n';

export function refresh(): void {
  state.classes.forEach(c => {
    if (c.nameEl) c.nameEl.textContent = c.name;
    if (c.counter) c.counter.textContent = t('classes.count', { n: c.samples.length });
  });
  // TM Pose reserves at least one validation example from each class.
  const ready = state.classes.length >= 2 && state.classes.every(c => c.samples.length >= 2);
  const trainBtn = $<HTMLButtonElement>('trainBtn');
  const training = trainBtn.getAttribute('aria-busy') === 'true';
  trainBtn.disabled = !ready || training;
  const exportBtn = $<HTMLButtonElement>('exportBtn');
  exportBtn.disabled = training || !state.trained || exportBtn.getAttribute('aria-busy') === 'true';
  const canPreview = !training && (state.trained || state.loaded !== null);
  const preview = $<HTMLButtonElement>('previewBtn');
  preview.disabled = !canPreview || preview.getAttribute('aria-busy') === 'true';
  if (!canPreview) state.previewOn = false;
  $('previewBtn').setAttribute('aria-pressed', String(state.previewOn));
  syncPreviewPanel();
  syncCaptureStrip();
  if (state.dlgClass && !$('samplesDlg').hidden) renderSamples();
  saveLocal();
}
