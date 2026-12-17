// Persistence in this browser: classes and samples survive a reload.
// The default page keeps them in localStorage; a session (URL option session=<name>) keeps them in IndexedDB.
import { CLASSES_KEY, PALETTE } from './constants';
import { scoped } from './storageKey';
import { readSession, writeSession, type SessionData } from './sessionStore';
import { serializeClasses, deserializeSample, type SerialClass } from './serialize';
import { state } from './state';

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let session: string | null = null;
/** A session is written only after its saved data has been read, so an early save cannot erase it. */
let sessionReady = false;

function snapshot(): SessionData {
  return { colorNext: state.colorNext, classes: serializeClasses(state.classes) };
}

/** Debounced: refresh() runs on every captured frame. */
export function saveLocal(): void {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeLocal, 400);
}

function writeLocal(): void {
  if (session) {
    if (sessionReady) writeSession(session, snapshot()).catch(() => undefined);
    return;
  }
  try {
    localStorage.setItem(scoped(CLASSES_KEY), JSON.stringify(snapshot()));
  } catch {
    // storage full or disabled: the page keeps working without it
  }
}

function apply(d: { colorNext?: number; classes?: SerialClass[] }): boolean {
  if (!Array.isArray(d.classes)) return false;
  state.colorNext = d.colorNext || 0;
  state.classes = d.classes.map(c => ({
    name: c.name,
    color: c.color || PALETTE[0],
    samples: (c.samples || []).map(deserializeSample)
  }));
  return true;
}

/** Restore classes from the last visit to the default page. Returns false when there is nothing usable. */
export function loadLocal(): boolean {
  try {
    const d = JSON.parse(localStorage.getItem(scoped(CLASSES_KEY)) ?? 'null') as { colorNext?: number; classes?: SerialClass[] } | null;
    return d ? apply(d) : false;
  } catch {
    return false;
  }
}

/** Makes this page a session: its classes and samples are read from and written to IndexedDB. */
export async function useSession(id: string): Promise<boolean> {
  session = id;
  try {
    const d = await readSession(id);
    return d ? apply(d) : false;
  } catch {
    return false;
  } finally {
    sessionReady = true;
  }
}
