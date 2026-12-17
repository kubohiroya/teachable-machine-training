// A small key-value store on IndexedDB, for the image and audio pages' sessions. One object store per database.
const STORE = 'kv';

function open(dbName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(dbName: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open(dbName);
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export function kvGet<T>(dbName: string, key: string): Promise<T | null> {
  return withStore<T | undefined>(dbName, 'readonly', s => s.get(key)).then(v => v ?? null);
}

export async function kvPut(dbName: string, key: string, value: unknown): Promise<void> {
  await withStore(dbName, 'readwrite', s => s.put(value, key));
}

export async function kvDelete(dbName: string, key: string): Promise<void> {
  await withStore(dbName, 'readwrite', s => s.delete(key));
}

export async function kvKeys(dbName: string): Promise<string[]> {
  const keys = await withStore<IDBValidKey[]>(dbName, 'readonly', s => s.getAllKeys());
  return keys.map(String);
}
