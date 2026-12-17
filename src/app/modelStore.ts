// Saved models by name. Used by the API (window.poseModelStore) and the URL options load= and save=.
import { cleanModelName, listSavedModels, loadSavedModel } from '../core/savedModels';
import { state } from '../core/state';
import { refresh } from '../ui/refresh';
import { t } from '../i18n';
import { saveToIndexedDb } from './exporter';
import { exportSessions } from '../core/sessionExport';
import { downloadBlob } from '../ui/dom';

function nameOf(raw: string): string {
  const name = cleanModelName(raw);
  if (!name) throw new Error(t('saved.badName'));
  return name;
}

/** Loads a saved model for the preview. Resolves to the model's class names. */
export async function loadForPreview(raw: string): Promise<string[]> {
  const name = nameOf(raw);
  const models = await listSavedModels();
  if (!models.some(m => m.name === name)) throw new Error(t('saved.notFound', { name }));
  state.loaded = await loadSavedModel(name);
  refresh();
  return state.loaded.labels;
}

/** Saves the trained model under this name. Resolves to its indexeddb:// URL. */
export async function saveAs(raw: string): Promise<string> {
  const name = nameOf(raw);
  await saveToIndexedDb(name);
  refresh();
  return 'indexeddb://' + name;
}

/** The sessions as one ZIP, downloaded as sessions.zip. */
export async function downloadSessions(names?: string[]): Promise<void> {
  downloadBlob(await exportSessions(names), 'sessions.zip');
}
