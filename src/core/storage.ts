// Local persistence in this browser: classes and samples survive a reload.
import { CLASSES_KEY, PALETTE } from './constants';
import { scoped } from './storageKey';
import { serializeClasses, deserializeSample, type SerialClass } from './serialize';
import { state } from './state';

let saveTimer: ReturnType<typeof setTimeout> | undefined;

/** Debounced: refresh() runs on every captured frame. */
export function saveLocal(): void {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeLocal, 400);
}

function writeLocal(): void {
  try {
    localStorage.setItem(scoped(CLASSES_KEY), JSON.stringify({ colorNext: state.colorNext, classes: serializeClasses(state.classes) }));
  } catch {
    // storage full or disabled: the page keeps working without it
  }
}

/** Restore classes from the last session. Returns false when there is nothing usable. */
export function loadLocal(): boolean {
  try {
    const d = JSON.parse(localStorage.getItem(scoped(CLASSES_KEY)) ?? 'null') as { colorNext?: number; classes?: SerialClass[] } | null;
    if (!d || !Array.isArray(d.classes)) return false;
    state.colorNext = d.colorNext || 0;
    state.classes = d.classes.map(c => ({
      name: c.name,
      color: c.color || PALETTE[0],
      samples: (c.samples || []).map(deserializeSample)
    }));
    return true;
  } catch {
    return false;
  }
}
