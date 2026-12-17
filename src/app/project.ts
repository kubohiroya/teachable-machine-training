// Project file: classes, samples and settings in one JSON file (step 4 save and load).
import { PALETTE, PROJECT_FORMAT } from '../core/constants';
import { deserializeSample, serializeClasses, type SerialClass } from '../core/serialize';
import { normalizeCfg, type RawCfg } from '../core/settings';
import { state } from '../core/state';
import { messageOf } from '../core/errors';
import { renderClasses } from '../ui/classList';
import { $, downloadBlob, setStatus } from '../ui/dom';
import { nextFrame, setBusy } from '../ui/busy';
import { t } from '../i18n';
import { modelName } from './exporter';
import { renderCfg, setFields } from './settingsPanel';

export interface ProjectFile {
  format: string;
  colorNext?: number;
  modelName?: string;
  options?: { dest?: string };
  cfg?: RawCfg;
  training?: { epochs: number; lr: number; batch: number; units: number };
  classes?: SerialClass[];
}

export function projectData(): ProjectFile {
  return {
    format: PROJECT_FORMAT,
    colorNext: state.colorNext,
    modelName: $<HTMLInputElement>('modelName').value,
    options: { dest: $<HTMLSelectElement>('optDest').value },
    cfg: state.cfg ?? undefined,
    training: {
      epochs: +$<HTMLInputElement>('epochs').value,
      lr: +$<HTMLInputElement>('lr').value,
      batch: +$<HTMLInputElement>('batch').value,
      units: +$<HTMLInputElement>('units').value
    },
    classes: serializeClasses(state.classes)
  };
}

export function applyProject(d: ProjectFile): void {
  if (!d || d.format !== PROJECT_FORMAT || !Array.isArray(d.classes)) throw new Error(t('project.badFormat'));
  state.classes = d.classes.map(c => ({
    name: String(c.name || t('project.defaultClass')),
    color: c.color || PALETTE[0] || '#666',
    samples: (c.samples || []).map(s => {
      if (!Array.isArray(s.x) || s.x.length !== 34 || !Array.isArray(s.kp) || s.kp.length !== 51) throw new Error(t('project.badSample'));
      return deserializeSample(s);
    })
  }));
  state.colorNext = d.colorNext || state.classes.length;
  if (d.cfg) {
    state.cfg = normalizeCfg(d.cfg);
    setFields(state.cfg);
    renderCfg();
  }
  const o = d.options ?? {};
  if (o.dest) $<HTMLSelectElement>('optDest').value = o.dest;
  if (d.modelName) $<HTMLInputElement>('modelName').value = d.modelName;
  if (d.training) {
    $<HTMLInputElement>('epochs').value = String(d.training.epochs);
    $<HTMLInputElement>('lr').value = String(d.training.lr);
    $<HTMLInputElement>('batch').value = String(d.training.batch);
    $<HTMLInputElement>('units').value = String(d.training.units);
  }
  state.trained = false;
  state.dlgClass = null;
  state.recording = null;
  renderClasses();
}

export function initProject(): void {
  $('projSave').addEventListener('click', async () => {
    const btn = $<HTMLButtonElement>('projSave');
    setBusy(btn, true);
    btn.disabled = true;
    try {
      await nextFrame();   // the spinner paints before the samples are serialised
      const name = modelName();
      downloadBlob(new Blob([JSON.stringify(projectData())], { type: 'application/json' }), `${name}-project.json`);
      setStatus(t('project.saved', { name }));
    } finally {
      setBusy(btn, false);
      btn.disabled = false;
    }
  });
  $('projFile').addEventListener('change', async e => {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    try {
      applyProject(JSON.parse(await f.text()) as ProjectFile);
      const samples = state.classes.reduce((n, c) => n + c.samples.length, 0);
      setStatus(t('project.loaded', { classes: state.classes.length, samples }));
    } catch (err) {
      setStatus(t('project.failed', { message: messageOf(err) }));
    }
    input.value = '';
  });
}
