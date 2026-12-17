// Models saved in this browser's IndexedDB (export destination 「IndexedDB」), listed and deleted through TensorFlow.js.
// The models are stored by name under indexeddb://<name>, so pages on the same origin can open them with tf.loadLayersModel.
import { META_PREFIX } from './constants';
import { t } from '../i18n';
import type { LoadedModel } from './types';

const SCHEME = 'indexeddb://';

/** Model names keep letters, digits, "_" and "-"; any other character becomes "-". Empty input gives an empty name. */
export function cleanModelName(raw: string): string {
  return raw.trim().replace(/[^\w-]/g, '-');
}

export interface SavedModel {
  /** Model name, as chosen in the 「モデル名」 field. */
  name: string;
  /** URL for tf.loadLayersModel(url), for example indexeddb://my-pose-model. */
  url: string;
  savedAt: Date;
  /** Topology and weights, in bytes. */
  bytes: number;
  /** Metadata saved with the model (classes, versions), or null when none was saved. */
  metadata: Record<string, unknown> | null;
}

function readMetadata(name: string): Record<string, unknown> | null {
  try {
    const raw = localStorage.getItem(META_PREFIX + name);
    const v: unknown = raw ? JSON.parse(raw) : null;
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Every model saved in this browser, newest first. */
export async function listSavedModels(): Promise<SavedModel[]> {
  const all = await tf.io.listModels();
  return Object.entries(all)
    .filter(([url]) => url.startsWith(SCHEME))
    .map(([url, info]): SavedModel => {
      const name = url.slice(SCHEME.length);
      return {
        name,
        url,
        savedAt: info.dateSaved,
        bytes: (info.modelTopologyBytes ?? 0) + (info.weightDataBytes ?? 0),
        metadata: readMetadata(name)
      };
    })
    .sort((a, b) => b.savedAt.getTime() - a.savedAt.getTime());
}

/** Loads a saved model for preview. Needs the metadata saved with it (the class names). */
export async function loadSavedModel(name: string): Promise<LoadedModel> {
  const metadata = readMetadata(name);
  if (!metadata || !Array.isArray(metadata.labels)) throw new Error(t('saved.noMetadata'));
  const model = await tmPose.load(SCHEME + name, metadata);
  return { name, labels: metadata.labels.map(String), model };
}

/** Deletes a saved model and its metadata. Resolves to false when no model has that name. */
export async function deleteSavedModel(name: string): Promise<boolean> {
  const all = await tf.io.listModels();
  if (!(SCHEME + name in all)) return false;
  await tf.io.removeModel(SCHEME + name);
  localStorage.removeItem(META_PREFIX + name);
  return true;
}
