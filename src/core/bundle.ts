// Projects (samples, settings and the trained model) kept in IndexedDB, and restoring a model from project files.
// Each page has its own database: pose, image and audio projects do not mix.
import { META_PREFIX } from './constants';
import { kvDelete, kvGet, kvKeys, kvPut } from './kvStore';
import type { ModelFiles } from './modelCapture';
import type { Bytes } from './zip';

export const POSE_PROJECTS_DB = 'webkit-pose-teach-projects';
export const IMAGE_PROJECTS_DB = 'webkit-image-projects';
export const AUDIO_PROJECTS_DB = 'webkit-audio-projects';

/** Folder of the model files inside a project ZIP. */
export const MODEL_DIR = 'model/';

export interface ProjectInfo {
  name: string;
  savedAt: number;
  bytes: number;
}

export interface ProjectStore {
  put(name: string, blob: Blob): Promise<void>;
  list(): Promise<ProjectInfo[]>;
  get(name: string): Promise<Blob | null>;
  remove(name: string): Promise<void>;
}

/** The projects of one page, kept as ZIP blobs in the IndexedDB database `db`. */
export function projectStore(db: string): ProjectStore {
  return {
    /** Stores a project under this name (replacing one with the same name). */
    async put(name, blob) {
      const info: ProjectInfo = { name, savedAt: Date.now(), bytes: blob.size };
      await kvPut(db, 'info:' + name, info);
      await kvPut(db, 'zip:' + name, blob);
    },
    /** Every project saved in this browser, newest first. */
    async list() {
      const keys = (await kvKeys(db)).filter(k => k.startsWith('info:'));
      const infos = await Promise.all(keys.map(k => kvGet<ProjectInfo>(db, k)));
      return infos.filter((i): i is ProjectInfo => i !== null).sort((a, b) => b.savedAt - a.savedAt);
    },
    get(name) {
      return kvGet<Blob>(db, 'zip:' + name);
    },
    async remove(name) {
      await kvDelete(db, 'info:' + name);
      await kvDelete(db, 'zip:' + name);
    }
  };
}

const pose = projectStore(POSE_PROJECTS_DB);
export const putProject = pose.put;
export const listProjects = pose.list;
export const getProject = pose.get;
export const deleteProject = pose.remove;

/** The three model files as ZIP entries under model/. */
export function modelZipEntries(m: ModelFiles): Array<[string, Bytes]> {
  const enc = new TextEncoder();
  return [
    [MODEL_DIR + 'model.json', enc.encode(m.modelJson)],
    [MODEL_DIR + 'weights.bin', new Uint8Array(m.weights)],
    [MODEL_DIR + 'metadata.json', enc.encode(m.metadata)]
  ];
}

/** The model/ entries of a project ZIP, or an empty list when it has no complete model. */
export function modelEntriesOf(files: ReadonlyMap<string, Bytes>): Array<[string, Bytes]> {
  const entries = [...files].filter(([k]) => k.startsWith(MODEL_DIR));
  const has = (f: string): boolean => entries.some(([k]) => k === MODEL_DIR + f);
  return has('model.json') && has('weights.bin') && has('metadata.json') ? entries : [];
}

/** The metadata.json of a project's model, or null when it is missing or not an object. */
export function modelMetadataOf(files: ReadonlyMap<string, Bytes>): Record<string, unknown> | null {
  const raw = files.get(MODEL_DIR + 'metadata.json');
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(new TextDecoder().decode(raw));
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Puts the model of a project (model/model.json, model/weights.bin, model/metadata.json) under
 * indexeddb://<name>, so the usual preview and model list find it.
 */
export async function restoreModelFiles(name: string, files: ReadonlyMap<string, Bytes>): Promise<void> {
  const json = files.get(MODEL_DIR + 'model.json');
  const weights = files.get(MODEL_DIR + 'weights.bin');
  const meta = files.get(MODEL_DIR + 'metadata.json');
  if (!json || !weights || !meta) throw new Error('model files are incomplete');
  const model = await tf.loadLayersModel(tf.io.browserFiles([
    new File([json], 'model.json', { type: 'application/json' }),
    new File([weights], 'weights.bin', { type: 'application/octet-stream' })
  ]));
  try {
    await model.save('indexeddb://' + name);
  } finally {
    model.dispose();
  }
  localStorage.setItem(META_PREFIX + name, new TextDecoder().decode(meta));
}

/**
 * Whether a project's model fits its classes: metadata.labels (or wordLabels for audio models) are the class names.
 * ordered: the labels must be in class order (image and pose); otherwise any order (audio sorts its labels).
 */
export function labelsMatch(metadata: Record<string, unknown> | null, names: readonly string[], ordered: boolean): boolean {
  const raw = metadata?.labels ?? metadata?.wordLabels;
  if (!Array.isArray(raw) || raw.length !== names.length) return false;
  const labels = raw.map(String);
  if (ordered) return labels.every((l, i) => l === names[i]);
  const a = [...labels].sort();
  const b = [...names].sort();
  return a.every((l, i) => l === b[i]);
}
