// Entry point: wires the modules together. Nothing runs at import time except this file.
import './styles/app.css';
import { addClass, renderClasses } from './ui/classList';
import { initConfirm } from './ui/confirm';
import { $ } from './ui/dom';
import { initSamplesDialog } from './ui/samplesDialog';
import { initTheme } from './ui/theme';
import { applyStaticText, t } from './i18n';
import { applyClassNames } from './core/classNames';
import { applyLaunchUi } from './app/launchUi';
import { parseLaunchParams } from './core/launch';
import { loadLocal } from './core/storage';
import { setStorageScope } from './core/storageKey';
import { initCamera } from './app/camera';
import { initExport } from './app/exporter';
import { initProject } from './app/project';
import { initRecording } from './app/recording';
import { initSettings } from './app/settingsPanel';
import { initTraining } from './app/train';

applyStaticText();
document.title = t('app.title');
initTheme();
initConfirm();
initSamplesDialog();
initCamera();
initRecording();
initTraining();
initExport();
initProject();
const launch = parseLaunchParams(location.search);
setStorageScope(launch.profile);
applyLaunchUi(launch);
initSettings(launch.cfg);
$('addClass').addEventListener('click', addClass);
const restored = loadLocal();
if (launch.classes) {
  applyClassNames(launch.classes);
} else if (!restored) {
  addClass();
  addClass();
}
renderClasses();
