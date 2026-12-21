// Recording samples: hold-to-record or hands-free N frames, with a start delay and a per-second frame rate.
import { colorOf, state } from '../core/state';
import type { ClassItem, Keypoint, Pose } from '../core/types';
import { $ } from '../ui/dom';
import { refresh } from '../ui/refresh';
import { hideSampleOverlay, renderSamples } from '../ui/samplesDialog';
import { addToCaptureStrip, beginCaptureStrip } from '../ui/captureStrip';
import { setCountdown, setHint, startCamera, viewCanvas } from './camera';
import { currentCfg } from './settingsPanel';
import { t } from '../i18n';

export async function startRec(c: ClassItem | null): Promise<void> {
  if (!c) return;
  if (!state.running) await startCamera();
  if (!state.running) return;
  if (!state.pressHeld && currentCfg().count < 1) return;   // released while the camera was starting
  // capture starts: clear the picked samples and hide the overlay
  state.selected = new Set();
  hideSampleOverlay();
  renderSamples();
  state.recording = c;
  beginCaptureStrip(c);
  const cf = currentCfg();
  state.recSession = { armedAt: performance.now(), captured: 0, last: 0, count: cf.count, handsFree: cf.count >= 1 };
  $('dlgRec').classList.add('on');
  $('dlgRec').textContent = t('dlg.recording');
}

export function stopRec(): void {
  state.recording = null;
  state.recSession = null;
  setCountdown(null);
  const b = $('dlgRec');
  b.classList.remove('on', 'stop');
  b.textContent = t('dlg.recordButton');
  refresh();
}

/** The record button while capturing: hands-free shows a stop control, hold-to-record shows the count. */
export function recLabel(): void {
  const s = state.recSession;
  if (!s) return;
  const b = $('dlgRec');
  if (s.handsFree) {
    b.textContent = t('dlg.stop', { n: s.captured, total: s.count });
    b.classList.add('stop');
  } else {
    b.textContent = t('dlg.recordingCount', { n: s.captured });
  }
}

/** Keypoints normalised to 0..1 of the square, for thumbnails. */
function normalizedKeypoints(kp: Keypoint[], S: number): Float32Array {
  const out = new Float32Array(51);
  kp.forEach((k, i) => {
    out[i * 3] = k.position.x / S;
    out[i * 3 + 1] = k.position.y / S;
    out[i * 3 + 2] = k.score;
  });
  return out;
}

/** Small JPEG of the camera frame (without the skeleton, which is drawn from the keypoints when shown). */
function snapshot(): string {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  c.getContext('2d')?.drawImage(viewCanvas, 0, 0, 128, 128);
  return c.toDataURL('image/jpeg', 0.6);
}

/** One frame while recording: countdown, then save a sample (with a pose, or without one when 'poseOnly' is off). */
export function recordFrame(pose: Pose | null, posenetOutput: Float32Array): void {
  const s = state.recSession;
  const rec = state.recording;
  if (!s || !rec) return;
  const now = performance.now();
  const c = currentCfg();
  const waited = (now - s.armedAt) / 1000;
  if (waited < c.delay) {
    setHint('', '');   // the countdown is drawn on the camera image instead
  } else if (s.count === 0 || s.captured < s.count) {
    if (now - s.last >= 1000 / c.fps && posenetOutput) {
      state.trained = false;
      const sample = {
        x: new Float32Array(posenetOutput),
        kp: pose ? normalizedKeypoints(pose.keypoints, viewCanvas.width) : new Float32Array(51),
        img: snapshot(),
        at: Date.now()
      };
      rec.samples.push(sample);
      addToCaptureStrip(sample);
      s.captured++;
      s.last = now;
      refresh();
    }
    setHint(t('camera.recording', { name: rec.name, n: s.count ? `${s.captured}/${s.count}` : `${s.captured}` }), colorOf(rec.name));
    recLabel();
  } else {
    setHint(t('camera.recordingDone', { name: rec.name, n: s.captured }), colorOf(rec.name));
    if (s.handsFree) stopRec();   // hands-free: finished after the set number of frames
  }
}

export function initRecording(): void {
  const recBtn = $('dlgRec');
  recBtn.addEventListener('pointerdown', e => {
    e.preventDefault();
    state.pressHeld = true;
    if (state.recording && state.recSession && state.recSession.handsFree) { stopRec(); return; }   // second press cancels hands-free
    void startRec(state.dlgClass);
  });
  (['pointerup', 'pointerleave', 'pointercancel'] as const).forEach(type => {
    recBtn.addEventListener(type, () => {
      state.pressHeld = false;
      if (state.recording && state.recSession && !state.recSession.handsFree) stopRec();
    });
  });
}
