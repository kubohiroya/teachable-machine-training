// The project: classes, samples, settings and (optionally) the trained model, as one ZIP or one IndexedDB record.
// No DOM handlers here; the save and load buttons live in project.ts.
import { PALETTE, PROJECT_FORMAT } from '../core/constants';
import { deserializeSample, serializeClasses, type SerialClass } from '../core/serialize';
import { makeZip, type Bytes } from '../core/zip';
import { normalizeCfg, type RawCfg } from '../core/settings';
import { state } from '../core/state';
import { collectModel } from '../core/modelFiles';
import { renderClasses } from '../ui/classList';
import { $ } from '../ui/dom';
import { t } from '../i18n';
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
  hasModel?: boolean;
}

const PHOTO_DIR = 'photos/';
const MODEL_DIR = 'model/';

export function dataUrlBytes(url: string): Bytes {
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}

export function bytesDataUrl(u8: Bytes): string {
  let bin = '';
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return `data:image/jpeg;base64,${btoa(bin)}`;
}

/** A signature of the classes and sample counts: a model matches the samples only while this is the same. */
export function sampleSignature(): string {
  return JSON.stringify(state.classes.map(c => [c.name, c.samples.length]));
}

/** The model files of this project: the trained model, or the model restored from a project. Empty when there is none. */
async function modelEntries(): Promise<Array<[string, Bytes]>> {
  const enc = new TextEncoder();
  if (state.trained) {
    const m = await collectModel();
    return [
      [MODEL_DIR + 'model.json', enc.encode(m.modelJson)],
      [MODEL_DIR + 'weights.bin', new Uint8Array(m.weights)],
      [MODEL_DIR + 'metadata.json', enc.encode(m.metadata)],
    ];
  }
  if (state.bundleModel && state.bundleModel.signature === sampleSignature()) return state.bundleModel.entries;
  return [];
}

/** The project as a .zip: project.json (classes, settings, and whether a model is included), one JPEG per photo, and model/ when a model exists. */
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
  const model = await modelEntries();
  const project: ProjectFile = { ...data, classes, hasModel: model.length > 0 };
  files.unshift(['project.json', new TextEncoder().encode(JSON.stringify(project))]);
  return makeZip([...files, ...model]);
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
  state.bundleModel = null;   // a restored model is set again by the caller when the project has one
  state.dlgClass = null;
  state.recording = null;
  renderClasses();
}

