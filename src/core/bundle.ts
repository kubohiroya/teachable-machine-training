// Projects (samples, settings and the trained model) kept in IndexedDB, and restoring a model from project files.
import { META_PREFIX } from './constants';
import { kvDelete, kvGet, kvKeys, kvPut } from './kvStore';
import type { Bytes } from './zip';

const DB = 'webkit-pose-teach-projects';

export interface ProjectInfo {
  name: string;
  savedAt: number;
  bytes: number;
}

/** Stores a project under this name in IndexedDB (replacing one with the same name). */
export async function putProject(name: string, blob: Blob): Promise<void> {
  const info: ProjectInfo = { name, savedAt: Date.now(), bytes: blob.size };
  await kvPut(DB, 'info:' + name, info);
  await kvPut(DB, 'zip:' + name, blob);
}

/** Every project saved in this browser, newest first. */
export async function listProjects(): Promise<ProjectInfo[]> {
  const keys = (await kvKeys(DB)).filter(k => k.startsWith('info:'));
  const infos = await Promise.all(keys.map(k => kvGet<ProjectInfo>(DB, k)));
  return infos.filter((i): i is ProjectInfo => i !== null).sort((a, b) => b.savedAt - a.savedAt);
}

export function getProject(name: string): Promise<Blob | null> {
  return kvGet<Blob>(DB, 'zip:' + name);
}

export async function deleteProject(name: string): Promise<void> {
  await kvDelete(DB, 'info:' + name);
  await kvDelete(DB, 'zip:' + name);
}

/**
 * Puts the model of a project (model/model.json, model/weights.bin, model/metadata.json) under
 * indexeddb://<name>, so the usual preview and model list find it.
 */
export async function restoreModelFiles(name: string, files: ReadonlyMap<string, Bytes>): Promise<void> {
  const json = files.get('model/model.json');
  const weights = files.get('model/weights.bin');
  const meta = files.get('model/metadata.json');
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
