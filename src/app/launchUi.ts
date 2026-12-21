// Applies the URL options to the page: hidden parts, the save button label, the framing check.
import type { LaunchParams } from '../core/launch';
import { state } from '../core/state';
import { $ } from '../ui/dom';
import { t } from '../i18n';

export function applyLaunchUi(launch: LaunchParams): void {
  document.documentElement.dataset.hide = launch.hide.join(' ');
  state.framing = launch.framing;
  if (launch.hide.includes('save')) {
    // without the save fields, the single button writes the three model files
    $<HTMLSelectElement>('optDest').value = 'download';
    if (launch.hide.includes('project')) $('saveHelp').textContent = t('save.modelFilesHelp');
  }
  if (launch.hide.includes('samples')) {
    $('dlgClearAll').textContent = t('dlg.retake');
  }
  if (launch.submit) {
    $('exportBtn').textContent = launch.submit;
  }
}
