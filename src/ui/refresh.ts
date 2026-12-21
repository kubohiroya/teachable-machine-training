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
  const ready = state.classes.length >= 2 && state.classes.every(c => c.samples.length > 0);
  $<HTMLButtonElement>('trainBtn').disabled = !ready;
  $<HTMLButtonElement>('exportBtn').disabled = !state.trained;
  const canPreview = state.trained || state.loaded !== null;
  $<HTMLButtonElement>('previewBtn').disabled = !canPreview;
  if (!canPreview) state.previewOn = false;
  $('previewBtn').setAttribute('aria-pressed', String(state.previewOn));
  syncPreviewPanel();
  syncCaptureStrip();
  if (state.dlgClass && !$('samplesDlg').hidden) renderSamples();
  saveLocal();
}
