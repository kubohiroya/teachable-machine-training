// Entry point: wires the modules together. Nothing runs at import time except this file.
import './styles/app.css';
import { addClass, renderClasses } from './ui/classList';
import { initConfirm } from './ui/confirm';
import { $ } from './ui/dom';
import { initSamplesDialog } from './ui/samplesDialog';
import { initTheme } from './ui/theme';
import { applyStaticText, t } from './i18n';
import { loadLocal } from './core/storage';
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
initSettings();
$('addClass').addEventListener('click', addClass);
if (!loadLocal()) {
  addClass();
  addClass();
}
renderClasses();
