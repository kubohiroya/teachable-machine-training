// Project file: classes, samples and settings in one JSON file (step 4 save and load).
import { PALETTE, PROJECT_FORMAT } from '../core/constants';
import { deserializeSample, serializeClasses, type SerialClass } from '../core/serialize';
import { makeZip, type Bytes } from '../core/zip';
import { readZip } from '../core/unzip';
import { normalizeCfg, type RawCfg } from '../core/settings';
import { state } from '../core/state';
import { messageOf } from '../core/errors';
import { renderClasses } from '../ui/classList';
import { $, downloadBlob, setStatus } from '../ui/dom';
import { nextFrame, setBusy } from '../ui/busy';
import { t } from '../i18n';
import { modelName } from './exporter';
import { renderCfg, setFields } from './settingsPanel';

/** A sample as stored in the ZIP: its photo is a separate file (imgFile); the JSON-only form keeps it inline (img). */
interface StoredSample { x: number[]; kp: number[]; at: number | null; img?: string | null; imgFile?: string | null }
interface StoredClass { name: string; color: string; samples: StoredSample[] }

export interface ProjectFile {
  format: string;
  colorNext?: number;
  modelName?: string;
  options?: { dest?: string };
  cfg?: RawCfg;
  training?: { epochs: number; lr: number; batch: number; units: number };
  classes?: Array<SerialClass | StoredClass>;
}

const PHOTO_DIR = 'photos/';

function dataUrlBytes(url: string): Bytes {
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}

function bytesDataUrl(u8: Bytes): string {
  let bin = '';
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return `data:image/jpeg;base64,${btoa(bin)}`;
}

/** The project as a .zip: project.json (numbers and settings) plus one JPEG file per photo. */
export async function projectZip(): Promise<Blob> {
  const data = projectData();
  const files: Array<[string, Bytes]> = [];
  let photo = 0;
  const classes: StoredClass[] = (data.classes ?? []).map(c => ({
    name: c.name,
    color: c.color,
    samples: c.samples.map(s => {
      const base = { x: s.x, kp: s.kp, at: s.at };
      if (!s.img) return { ...base, imgFile: null };
      const imgFile = `${PHOTO_DIR}${String(++photo).padStart(5, '0')}.jpg`;
      files.push([imgFile, dataUrlBytes(s.img)]);
      return { ...base, imgFile };
    }),
  }));
  const project: ProjectFile = { ...data, classes };
  files.unshift(['project.json', new TextEncoder().encode(JSON.stringify(project))]);
  return makeZip(files);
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

export function applyProject(d: ProjectFile, files?: ReadonlyMap<string, Bytes>): void {
  if (!d || d.format !== PROJECT_FORMAT || !Array.isArray(d.classes)) throw new Error(t('project.badFormat'));
  state.classes = d.classes.map(c => ({
    name: String(c.name || t('project.defaultClass')),
    color: c.color || PALETTE[0] || '#666',
    samples: (c.samples || []).map(s => {
      if (!Array.isArray(s.x) || s.x.length !== 34 || !Array.isArray(s.kp) || s.kp.length !== 51) throw new Error(t('project.badSample'));
      let img: string | null = s.img ?? null;
      if ('imgFile' in s && s.imgFile) {
        const bytes = files?.get(s.imgFile);
        if (!bytes) throw new Error(t('project.badSample'));
        img = bytesDataUrl(bytes);
      }
      return deserializeSample({ x: s.x, kp: s.kp, at: s.at ?? null, img });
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
      downloadBlob(await projectZip(), `${name}-project.zip`);
      setStatus(t('project.saved', { name }));
    } finally {
      setBusy(btn, false);
      btn.disabled = false;
    }
  });
  $('projLoadBtn').addEventListener('click', () => { $('projFile').click(); });
  $('projFile').addEventListener('change', async e => {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    try {
      if (/\.zip$/i.test(f.name) || f.type === 'application/zip') {
        const files = await readZip(f);
        const pj = files.get('project.json');
        if (!pj) throw new Error(t('project.badFormat'));
        applyProject(JSON.parse(new TextDecoder().decode(pj)) as ProjectFile, files);
      } else {
        applyProject(JSON.parse(await f.text()) as ProjectFile);
      }
      const samples = state.classes.reduce((n, c) => n + c.samples.length, 0);
      setStatus(t('project.loaded', { classes: state.classes.length, samples }));
    } catch (err) {
      setStatus(t('project.failed', { message: messageOf(err) }));
    }
    input.value = '';
  });
}
