// Entry point: wires the modules together. Nothing runs at import time except this file.
import './styles/app.css';
import { addClass, renderClasses } from './ui/classList';
import { initConfirm } from './ui/confirm';
import { $ } from './ui/dom';
import { initSamplesDialog } from './ui/samplesDialog';
import { initCaptureStrip } from './ui/captureStrip';
import { initTheme } from './ui/theme';
import { applyStaticText, t } from './i18n';
import { applyClassNames } from './core/classNames';
import { cleanModelName, deleteSavedModel, listSavedModels } from './core/savedModels';
import { downloadSessions, loadForPreview, saveAs } from './app/modelStore';
import { exportSessions } from './core/sessionExport';
import { removeSessions } from './core/clearStore';
import { setStatus } from './ui/dom';
import { messageOf } from './core/errors';
import { state } from './core/state';
import { applyLaunchUi } from './app/launchUi';
import { parseLaunchParams } from './core/launch';
import { loadLocal, useSession } from './core/storage';
import { setStorageScope } from './core/storageKey';
import { initCamera } from './app/camera';
import { initExport } from './app/exporter';
import { initProject } from './app/project';
import { initRecording } from './app/recording';
import { initSettings } from './app/settingsPanel';
import { initSavedDialog } from './ui/savedDialog';
import { initTraining } from './app/train';

// Saved-model API, also usable from other pages on this origin (for example GitHub Pages project sites).
window.poseModelStore = {
  list: listSavedModels,
  remove: deleteSavedModel,
  load: loadForPreview,
  save: saveAs,
  exportSessions,
  downloadSessions,
  removeSessions
};

applyStaticText();
document.title = t('app.title');
initTheme();
initConfirm();
initSamplesDialog();
initCaptureStrip();
initCamera();
initRecording();
initTraining();
initExport();
initProject();
initSavedDialog();
async function start(): Promise<void> {
  const launch = parseLaunchParams(location.search);
  setStorageScope(launch.profile);
  applyLaunchUi(launch);
  initSettings(launch.cfg);
  const heading = document.querySelector('h1');
  if (launch.session && heading) heading.textContent += ` · ${launch.session}`;
  // the model is named after the session unless model= says otherwise (ASCII names only, see cleanModelName)
  const modelFrom = launch.modelName ?? launch.session;
  if (modelFrom) $<HTMLInputElement>('modelName').value = cleanModelName(modelFrom) || 'pose-model';
  state.autoSaveName = launch.saveName ? cleanModelName(launch.saveName) || null : null;
  $('addClass').addEventListener('click', addClass);
  const restored = launch.session ? await useSession(launch.session) : loadLocal();
  if (launch.classes) {
    applyClassNames(launch.classes);
  } else if (!restored) {
    addClass();
    addClass();
  }
  renderClasses();

  // URL option load=<name>: load that saved model for the preview
  if (launch.loadName) {
    const name = launch.loadName;
    loadForPreview(name)
      .then(() => setStatus(t('saved.loaded', { name })))
      .catch(e => setStatus(t('saved.loadFailed', { message: messageOf(e) })));
  }
}

void start();
