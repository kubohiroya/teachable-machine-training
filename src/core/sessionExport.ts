// Bulk export of sessions: one ZIP with a folder per session (project.json, and the model files when a model was saved).
import { META_PREFIX, PROJECT_FORMAT } from './constants';
import { modelJsonOf } from './modelFiles';
import { listSessionIds, readSession } from './sessionStore';
import { makeZip, type Bytes } from './zip';
import { t } from '../i18n';
import type { ModelArtifacts } from './types';

const enc = new TextEncoder();

/** The saved model of one session as model.json, weights.bin and metadata.json, or null when it has no model. */
async function modelFilesOf(id: string): Promise<Array<[string, Bytes]> | null> {
  let model;
  try {
    model = await tf.loadLayersModel('indexeddb://' + id);
  } catch {
    return null;
  }
  try {
    const box: { art?: ModelArtifacts } = {};
    await model.save(tf.io.withSaveHandler(async (art: ModelArtifacts) => {
      box.art = art;
      return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyType: 'JSON' } };
    }));
    const a = box.art;
    if (!a) return null;
    const files: Array<[string, Bytes]> = [
      [`${id}/model.json`, enc.encode(modelJsonOf(a))],
      [`${id}/weights.bin`, new Uint8Array(a.weightData)]
    ];
    const meta = localStorage.getItem(META_PREFIX + id);
    if (meta) files.push([`${id}/metadata.json`, enc.encode(meta)]);
    return files;
  } finally {
    model.dispose();
  }
}

/**
 * The sessions as one ZIP. Without names, every session in this browser is included.
 * Rejects when none of the named sessions exists.
 */
export async function exportSessions(names?: string[]): Promise<Blob> {
  const all = await listSessionIds();
  const ids = names && names.length > 0 ? all.filter(id => names.includes(id)) : all;
  if (ids.length === 0) throw new Error(t('sessions.none'));
  const files: Array<[string, Bytes]> = [];
  for (const id of ids) {
    const d = await readSession(id);
    if (!d) continue;
    const project = { format: PROJECT_FORMAT, modelName: id, colorNext: d.colorNext, classes: d.classes };
    files.push([`${id}/project.json`, enc.encode(JSON.stringify(project))]);
    const model = await modelFilesOf(id);
    if (model) files.push(...model);
  }
  return makeZip(files);
}
