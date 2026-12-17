// Per-session storage in IndexedDB (used with the URL option session=<name>).
// Each session keeps its classes and samples, including the photos, apart from the other sessions.
import type { SerialClass } from './serialize';

const DB_NAME = 'webkit-pose-teach-sessions';
const STORE = 'sessions';

export interface SessionData {
  colorNext: number;
  classes: SerialClass[];
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Reads one session. Resolves to null when the session has no data yet. */
export async function readSession(id: string): Promise<SessionData | null> {
  const db = await open();
  try {
    return await new Promise<SessionData | null>((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(id);
      req.onsuccess = () => resolve((req.result as SessionData | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/** The ids of all sessions in this browser. */
export async function listSessionIds(): Promise<string[]> {
  const db = await open();
  try {
    return await new Promise<string[]>((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAllKeys();
      req.onsuccess = () => resolve((req.result as IDBValidKey[]).map(String));
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/** Writes one session, replacing its previous data. */
export async function writeSession(id: string, data: SessionData): Promise<void> {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(data, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Deletes one session's stored data. Resolves whether or not the session existed. */
export async function deleteSession(id: string): Promise<void> {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
