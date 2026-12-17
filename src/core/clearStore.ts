// Deletes this app's stored data in the browser: sessions (IndexedDB), the models saved for them, and model metadata.
import { META_PREFIX } from './constants';
import { deleteSession, listSessionIds } from './sessionStore';

const SCHEME = 'indexeddb://';

/** Removes one model (TensorFlow.js IndexedDB entry) and its metadata, if they exist. */
async function removeModelAndMeta(name: string, all: Record<string, unknown>): Promise<boolean> {
  let removed = false;
  if (SCHEME + name in all) {
    await tf.io.removeModel(SCHEME + name);
    removed = true;
  }
  if (localStorage.getItem(META_PREFIX + name) !== null) {
    localStorage.removeItem(META_PREFIX + name);
    removed = true;
  }
  return removed;
}

/**
 * Removes the named sessions with their saved models, or every session and every model saved by this app when no names are given.
 * Models of other pages on the same origin are left alone. Resolves to the number of sessions and models removed.
 */
export async function removeSessions(names?: string[]): Promise<number> {
  const all = await tf.io.listModels();
  const metaNames = Object.keys(localStorage)
    .filter(k => k.startsWith(META_PREFIX))
    .map(k => k.slice(META_PREFIX.length));
  const targets = names && names.length > 0
    ? [...new Set(names)]
    : [...new Set([...(await listSessionIds()), ...metaNames])];
  const sessionIds = await listSessionIds();
  let count = 0;
  for (const name of targets) {
    if (sessionIds.includes(name)) {
      await deleteSession(name);
      count++;
    }
    if (await removeModelAndMeta(name, all)) count++;
  }
  return count;
}
