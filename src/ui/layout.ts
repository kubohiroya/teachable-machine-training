// Where the class list and the class detail panel sit, and which step-1 controls are locked.
import { state } from '../core/state';
import { $ } from './dom';

/** While a class is open, the class list is hidden and the detail panel takes its place. */
export function placeDetail(): void {
  const panel = $('samplesDlg');
  const box = $('classes');
  const c = state.dlgClass;
  if (!c || !state.classes.includes(c)) {
    state.dlgClass = null;
    $('panelHome').appendChild(panel);
    panel.hidden = true;
    box.hidden = false;
    lockStep1();
    return;
  }
  box.after(panel);
  box.hidden = true;
  panel.hidden = false;
  lockStep1();
}

/** While the class detail is open, the camera controls in step 1 are disabled. */
export function lockStep1(): void {
  const lock = !$('samplesDlg').hidden;
  $('stepCam').querySelectorAll<HTMLElement>('button, input, select').forEach(el => {
    (el as HTMLButtonElement).disabled = lock;
  });
  $<HTMLButtonElement>('startBtn').disabled = lock || state.camStarting;
}
