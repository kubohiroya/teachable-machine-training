// Camera: start and stop, the frame loop that draws the mirrored square and the skeleton, and the hint line.
import { MIN_CONF } from '../core/constants';
import { colorOf, requireTp, state } from '../core/state';
import type { ClassPrediction, Pose } from '../core/types';
import { messageOf } from '../core/errors';
import { $ } from '../ui/dom';
import { setBusy } from '../ui/busy';
import { lockStep1 } from '../ui/layout';
import { refresh } from '../ui/refresh';
import { showBars } from '../ui/previewPanel';
import { drawSkeleton } from '../ui/thumbs';
import { recordFrame, recLabel, stopRec } from './recording';
import { currentCfg } from './settingsPanel';
import { ensurePoseRuntime } from './poseRuntime';
import { t } from '../i18n';

/** The model that answers the preview: the trained one, or else the loaded one. */
function previewPredictor(): { predict(x: Float32Array): Promise<ClassPrediction[]> } {
  return state.trained || !state.loaded ? requireTp() : state.loaded.model;
}

// Shoulders and hips: the upper body must be in frame for the pose to be taken.
const FRAMING_KEYPOINTS = [5, 6, 11, 12];
let framingOk: boolean | null = null;

function updateFraming(pose: Pose | null): void {
  const ok = pose !== null && FRAMING_KEYPOINTS.every(i => (pose.keypoints[i]?.score ?? 0) >= MIN_CONF);
  if (ok === framingOk) return;
  framingOk = ok;
  $('camInfo').textContent = t(ok ? 'camera.framingOk' : 'camera.framingNg');
}

/** The square the model sees (the centre of the camera image, mirrored). */
export const viewCanvas = $<HTMLCanvasElement>('view');

/**
 * The skeleton, on its own canvas over the camera image. The view canvas is redrawn from the video on every
 * animation frame, so a skeleton drawn into it would be wiped before the browser shows it; it would also end up
 * in what the model and the sample photos see.
 */
const poseLayer = $<HTMLCanvasElement>('poseLayer');

function clearPoseLayer(): void {
  poseLayer.getContext('2d')?.clearRect(0, 0, poseLayer.width, poseLayer.height);
}

function viewCtx(): CanvasRenderingContext2D {
  const c = viewCanvas.getContext('2d');
  if (!c) throw new Error('Canvas 2D is not supported');
  return c;
}

/** Hint line over the camera image, with a background colour for the class. */
export function setHint(text: string, background: string): void {
  const h = $('hint');
  h.textContent = text;
  h.style.background = background;
}

/** Countdown layer over the camera image. An HTML layer, so the canvas (what the model and samples see) stays clean. */
export function setCountdown(text: string | null): void {
  const el = $('countdown');
  el.textContent = text ?? '';
  el.hidden = !text;
}

/** One start at a time; the 撮影 button can start the camera too. */
export function startCamera(): Promise<void> {
  if (state.camPromise) return state.camPromise;
  state.camStarting = true;
  lockStep1();
  state.camPromise = startCameraInner().finally(() => {
    state.camPromise = null;
    state.camStarting = false;
    lockStep1();
  });
  return state.camPromise;
}

async function startCameraInner(): Promise<void> {
  $<HTMLButtonElement>('startBtn').disabled = true;
  $('camInfo').textContent = t('camera.preparing');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    const video = document.createElement('video');
    video.setAttribute('playsinline', '');
    video.muted = true;
    video.srcObject = stream;
    state.video = video;
    await new Promise<void>(resolve => { video.onloadedmetadata = () => resolve(); });
    await video.play();
    await ensurePoseRuntime();
    state.running = true;
    framingOk = null;
    $('previewHelp').textContent = t('preview.help');
    state.lastPoseAt = performance.now();
    $('camInfo').textContent = t('camera.running', { backend: tf.getBackend() });
    $('startBtn').hidden = true;
    $('stopBtn').hidden = false;
    state.loopToken++;
    requestAnimationFrame(tick);
  } catch (e) {
    releaseVideo();
    $('camInfo').textContent = t('camera.failed', { message: messageOf(e) });
    $<HTMLButtonElement>('startBtn').disabled = false;
  }
}

function releaseVideo(): void {
  const video = state.video;
  if (video && video.srcObject) {
    (video.srcObject as MediaStream).getTracks().forEach(track => track.stop());
    video.srcObject = null;
  }
  state.video = null;
}

export function stopCamera(): void {
  state.running = false;
  state.previewOn = false;
  state.loopToken++;
  stopRec();
  releaseVideo();
  const ctx = viewCtx();
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, viewCanvas.width, viewCanvas.height);
  clearPoseLayer();
  setHint(t('camera.hintStart'), '');
  $('camInfo').textContent = t('camera.stopped');
  $<HTMLButtonElement>('startBtn').hidden = false;
  $<HTMLButtonElement>('startBtn').disabled = false;
  $('stopBtn').hidden = true;
  lockStep1();
  refresh();
}

/** Copies the centre square of the video into the view canvas, mirrored (the default "mirrored" setting). */
function drawFrame(): void {
  const video = state.video;
  if (!video) return;
  const vw = video.videoWidth, vh = video.videoHeight, s = Math.min(vw, vh);
  if (viewCanvas.width !== s) { viewCanvas.width = s; viewCanvas.height = s; }
  const ctx = viewCtx();
  ctx.save();
  ctx.translate(s, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, (vw - s) / 2, (vh - s) / 2, s, s, 0, 0, s, s);
  ctx.restore();
}

/** Opacity of the nose, eye and ear dots on the camera preview: 90% transparent, so they do not hide the face. */
const FACE_GUIDE_ALPHA = 0.1;

/** Draws the pose on the skeleton layer (cleared when no pose was found). */
function drawPose(pose: Pose | null): void {
  const S = viewCanvas.width;
  if (poseLayer.width !== S) { poseLayer.width = S; poseLayer.height = S; }
  const ctx = poseLayer.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, S, S);
  if (!pose) return;
  const kp = pose.keypoints;
  drawSkeleton(ctx, i => {
    const k = kp[i];
    return k ? [k.position.x, k.position.y, k.score] : [0, 0, 0];
  }, S, FACE_GUIDE_ALPHA);
}

/** Frame loop: record while the button is held, preview predictions after training. */
async function tick(): Promise<void> {
  const my = state.loopToken;
  if (!state.running) return;
  drawFrame();
  // drawn before the await so the countdown stays on screen while the pose is estimated
  if (state.recording && state.recSession) {
    const waited = (performance.now() - state.recSession.armedAt) / 1000;
    const d = currentCfg().delay;
    if (waited < d) {
      const secs = Math.ceil(d - waited);
      setCountdown(t('camera.countdown', { n: secs }));
      $('dlgRec').textContent = t('camera.countdownButton', { n: secs });
    } else {
      setCountdown(null);
      recLabel();   // also when no pose is found, so the button does not keep the countdown text
    }
  }
  const { pose = null, posenetOutput } = await requireTp().estimatePose(viewCanvas, false);
  drawPose(pose);
  if (state.framing) updateFraming(pose);
  if (pose && pose.score >= MIN_CONF) {
    state.lastPoseAt = performance.now();
    if (state.recording && state.recSession) {
      recordFrame(pose, posenetOutput);
    } else if ((state.trained || state.loaded) && state.previewOn) {
      // preview after training or after loading a saved model: top class and confidence on the camera, plus the per-class bars
      const res = await previewPredictor().predict(posenetOutput);
      showBars(res);
      const top = res.reduce((a, b) => (b.probability > a.probability ? b : a));
      setHint(`${top.className}　${(top.probability * 100).toFixed(0)}%`, colorOf(top.className));
    } else {
      setHint(t('camera.hintReady'), '');
    }
  } else if (state.recording && state.recSession && currentCfg().poseOnly === false) {
    recordFrame(null, posenetOutput);   // option off: keep saving frames without a pose
  } else if (performance.now() - state.lastPoseAt > 500) {
    // show the message only after 0.5 s without a pose, so brief drops do not flicker
    setHint(t('camera.hintNoPose'), '');
  }
  if (state.running && my === state.loopToken) requestAnimationFrame(tick);
}

async function togglePreview(): Promise<void> {
  const button = $<HTMLButtonElement>('previewBtn');
  const help = $('previewHelp');
  help.textContent = t('preview.help');
  if (!state.running) {
    button.disabled = true;
    setBusy(button, true);
    help.textContent = t('camera.preparing');
    try {
      await startCamera();
    } finally {
      setBusy(button, false);
      help.textContent = state.running ? t('preview.help') : $('camInfo').textContent;
      refresh();
    }
    if (!state.running || button.disabled) return;
  }
  state.previewOn = !state.previewOn;
  refresh();
  if (state.previewOn) $('camCard').scrollIntoView({ block: 'nearest' });
}

export function initCamera(): void {
  $('previewBtn').addEventListener('click', () => { void togglePreview(); });
  $('startBtn').addEventListener('click', () => { void startCamera(); });
  $('stopBtn').addEventListener('click', stopCamera);
}
