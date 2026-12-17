// Image model trainer (separate page, image.html). Camera frames are the samples, and the model is a Teachable Machine image model
// from the TurboWarp runtime (tmImage). Same layout, wording and class handling as the pose page. Nothing of the pose page's code.
import '../styles/app.css';
import { PALETTE } from '../core/constants';
import { useFastestBackend } from '../core/backend';
import { kvGet, kvPut } from '../core/kvStore';
import { initThemeToggle } from '../core/themeToggle';
import { renderClassCards } from '../ui/classCards';

export {};

interface TmImageTeachable {
  addExample(classIndex: number, sample: HTMLCanvasElement): Promise<void>;
  train(params: { denseUnits: number; epochs: number; learningRate: number; batchSize: number },
    callbacks?: { onEpochEnd?: (epoch: number) => void | Promise<void> }): Promise<unknown>;
  predict(image: HTMLCanvasElement): Promise<{ className: string; probability: number }[]>;
  setLabels(labels: string[]): void;
  setName(name: string): void;
  getMetadata(): Record<string, unknown>;
  save(url: string): Promise<unknown>;
}

declare const tmImage: {
  createTeachable(metadata: Record<string, unknown>): Promise<TmImageTeachable>;
};

declare const tf: {
  version: Record<string, string>;
  io: {
    listModels(): Promise<Record<string, { dateSaved: Date; modelTopologyBytes?: number; weightDataBytes?: number }>>;
    removeModel(url: string): Promise<unknown>;
  };
};

interface ImageClass {
  name: string;
  color: string;
  samples: HTMLCanvasElement[];
}

/** Input size of the image model; each sample is stored at this size. */
const SIZE = 224;
/** Prefix for names in IndexedDB, so that image models do not mix with the pose models. */
const PREFIX = 'image-';
const SCHEME = 'indexeddb://';
const META_PREFIX = 'webkit-pose-teach-meta-';
const PREVIEW_INTERVAL_MS = 300;
/** IndexedDB database for the image sessions (?session=<name>). One record per session. */
const SESSION_DB = 'webkit-image-sessions';
const SAVE_DELAY_MS = 400;

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

const view = $<HTMLCanvasElement>('view');
const viewCtx = view.getContext('2d') as CanvasRenderingContext2D;

let video: HTMLVideoElement | null = null;
let stream: MediaStream | null = null;
let running = false;
let capturing = false;
let teachable: TmImageTeachable | null = null;
let trained = false;
let previewOn = false;
let lastPreviewAt = 0;
let colorNext = 0;
let openIndex: number | null = null;
const selected = new Set<number>();
const classes: ImageClass[] = [];

// Session (?session=<name>): the classes and their photos are kept in IndexedDB and restored on the next visit.
interface StoredSession { classes: { name: string; color: string; samples: string[] }[]; colorNext: number }
let sessionId: string | null = null;
let sessionReady = false;
let saveTimer: number | undefined;

function setStatus(text: string): void { $('status').textContent = text; }
function setInfo(text: string): void { $('camInfo').textContent = text; }
function errorText(e: unknown): string { return e instanceof Error ? e.message : String(e); }

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Model names keep letters, digits, "_" and "-"; any other character becomes "-" (as on the pose page). */
function cleanName(raw: string): string {
  return raw.trim().replace(/[^\w-]/g, '-') || 'image-model';
}

/** The settings of the 撮影 (the ⚙️ panel). */
function captureSettings(): { delay: number; fps: number; count: number } {
  const num = (id: string, fallback: number): number => {
    const v = Number($<HTMLInputElement>(id).value);
    return Number.isFinite(v) && v > 0 ? v : fallback;
  };
  return { delay: num('cfgDelay', 3), fps: Math.min(10, num('cfgFps', 2)), count: Math.min(200, Math.round(num('cfgCount', 20))) };
}

/** Copies the centre square of the video into the view canvas, mirrored (as the pose page does by default). */
function drawFrame(): void {
  if (!video) return;
  const vw = video.videoWidth, vh = video.videoHeight, s = Math.min(vw, vh);
  viewCtx.save();
  viewCtx.translate(SIZE, 0);
  viewCtx.scale(-1, 1);
  viewCtx.drawImage(video, (vw - s) / 2, (vh - s) / 2, s, s, 0, 0, SIZE, SIZE);
  viewCtx.restore();
}

/** A copy of the current view, at model size. */
function snapshot(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not supported');
  ctx.drawImage(view, 0, 0, SIZE, SIZE);
  return c;
}

function setCountdown(text: string | null): void {
  const el = $('countdown');
  el.textContent = text ?? '';
  el.hidden = !text;
}

async function startCamera(): Promise<void> {
  $<HTMLButtonElement>('startBtn').disabled = true;
  setInfo('カメラを準備しています…');
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    const v = document.createElement('video');
    v.setAttribute('playsinline', '');
    v.muted = true;
    v.srcObject = stream;
    await new Promise<void>(resolve => { v.onloadedmetadata = () => resolve(); });
    await v.play();
    video = v;
    const backend = await useFastestBackend();
    running = true;
    $('startBtn').hidden = true;
    $<HTMLButtonElement>('startBtn').disabled = false;
    $('stopBtn').hidden = false;
    setInfo(`カメラ動作中（${backend}）`);
    requestAnimationFrame(tick);
  } catch (e) {
    setInfo(`カメラを開けませんでした: ${errorText(e)}`);
    $<HTMLButtonElement>('startBtn').disabled = false;
  }
}

function stopCamera(): void {
  running = false;
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  video = null;
  viewCtx.fillStyle = '#111';
  viewCtx.fillRect(0, 0, SIZE, SIZE);
  $('hint').hidden = true;
  setCountdown(null);
  $('startBtn').hidden = false;
  $('stopBtn').hidden = true;
  setInfo('');
}

/** Frame loop: draws the view and, in preview, shows the top class on the camera and the bars beside it. */
function tick(): void {
  if (!running) return;
  drawFrame();
  const now = performance.now();
  if (teachable && previewOn && !capturing && now - lastPreviewAt > PREVIEW_INTERVAL_MS) {
    lastPreviewAt = now;
    void predictView(teachable);
  }
  requestAnimationFrame(tick);
}

async function predictView(model: TmImageTeachable): Promise<void> {
  const res = await model.predict(view);
  const top = res.reduce((a, b) => (b.probability > a.probability ? b : a));
  const hint = $('hint');
  hint.hidden = false;
  hint.textContent = `${top.className}　${Math.round(top.probability * 100)}%`;
  $('pvList').replaceChildren(...res.map(r => {
    const row = document.createElement('div');
    row.className = 'pv-row';
    const head = document.createElement('div');
    head.className = 'pv-head';
    const name = document.createElement('span');
    name.className = 'pv-name';
    const dot = document.createElement('i');
    dot.className = 'dot';
    dot.style.background = classes.find(c => c.name === r.className)?.color ?? PALETTE[0];
    const label = document.createElement('span');
    label.className = 'pv-label';
    label.textContent = r.className;
    name.append(dot, label);
    const pct = document.createElement('span');
    pct.className = 'pv-pct';
    pct.textContent = `${Math.round(r.probability * 100)}%`;
    head.append(name, pct);
    const track = document.createElement('div');
    track.className = 'pv-track';
    const fill = document.createElement('span');
    fill.className = 'pv-fill';
    fill.style.width = `${Math.round(r.probability * 100)}%`;
    track.append(fill);
    row.append(head, track);
    return row;
  }));
}

function setPreview(on: boolean): void {
  previewOn = on;
  $('previewBtn').setAttribute('aria-pressed', String(on));
  $('pvPanel').hidden = !on;
  if (!on) $('hint').hidden = true;
}

// ---- classes ----

function renderClasses(): void {
  const detail = $('samplesDlg');
  // park the detail panel outside the card list, so rebuilding the cards does not remove it
  $('panelHome').appendChild(detail);
  if (openIndex !== null && (classes[openIndex] === undefined)) openIndex = null;
  renderClassCards($('classes'), classes.map(c => ({
    name: c.name, color: c.color, count: c.samples.length, unit: '枚', locked: false
  })), {
    openIndex,
    detail: openIndex !== null ? detail : null,
    onOpen: i => { openIndex = openIndex === i ? null : i; selected.clear(); renderClasses(); },
    onReorder: (from, to) => reorder(from, to),
    onRename: (i, raw) => rename(i, raw)
  });
  $('classesEmpty').hidden = classes.length > 0;
  detail.hidden = openIndex === null;
  if (openIndex !== null) renderDetail();
  const ready = classes.length >= 2 && classes.every(c => c.samples.length > 0);
  $<HTMLButtonElement>('trainBtn').disabled = !ready || capturing;
  $<HTMLButtonElement>('previewBtn').disabled = !trained;
  $<HTMLButtonElement>('exportBtn').disabled = !trained;
  $<HTMLButtonElement>('dlgRec').disabled = !running || capturing;
}

/** The class detail: the photos of the open class, with selection and deletion. */
function renderDetail(): void {
  const cls = openIndex !== null ? classes[openIndex] : undefined;
  if (!cls) return;
  $('dlgDot').style.background = cls.color;
  $('dlgName').textContent = cls.name;
  $('dlgCount').textContent = `${cls.samples.length} 枚（選択 ${selected.size}）`;
  $('dlgEmpty').hidden = cls.samples.length > 0;
  $('dlgGrid').replaceChildren(...cls.samples.map((s, i) => {
    const thumb = document.createElement('div');
    thumb.className = 'thumb' + (selected.has(i) ? ' sel' : '');
    const copy = document.createElement('canvas');
    copy.width = SIZE;
    copy.height = SIZE;
    copy.getContext('2d')?.drawImage(s, 0, 0);
    const mark = document.createElement('span');
    mark.className = 'mark';
    mark.textContent = selected.has(i) ? '✓' : '';
    thumb.append(copy, mark);
    thumb.addEventListener('click', () => {
      if (selected.has(i)) selected.delete(i); else selected.add(i);
      renderDetail();
    });
    return thumb;
  }));
}

function rename(index: number, raw: string): void {
  const cls = classes[index];
  const name = raw.trim();
  if (!cls) return;
  if (!name || classes.some((c, i) => i !== index && c.name === name)) {
    setStatus(name ? `「${name}」はすでにあります。` : 'クラス名を入れてください。');
    renderClasses();
    return;
  }
  if (cls.name === name) return;
  cls.name = name;
  resetModel();
  scheduleSave();
}

function reorder(from: number, to: number): void {
  const [moved] = classes.splice(from, 1);
  if (!moved) return;
  classes.splice(to, 0, moved);
  if (openIndex === from) openIndex = to;
  resetModel();
  scheduleSave();
}

function resetModel(): void {
  teachable = null;
  trained = false;
  setPreview(false);
  renderClasses();
}

function addClass(): void {
  let n = classes.length + 1;
  while (classes.some(c => c.name === `クラス${n}`)) n++;
  classes.push({ name: `クラス${n}`, color: PALETTE[colorNext++ % PALETTE.length] ?? '#666', samples: [] });
  openIndex = classes.length - 1;
  selected.clear();
  resetModel();
  scheduleSave();
}

/** The confirmation dialog of the page (window.confirm is blocked in the embedded viewer). */
function askConfirm(text: string): Promise<boolean> {
  const dlg = $<HTMLDialogElement>('confirmDlg');
  $('confirmText').textContent = text;
  return new Promise(resolve => {
    const yes = $('confirmYes');
    const no = $('confirmNo');
    const done = (ok: boolean): void => {
      yes.removeEventListener('click', onYes);
      no.removeEventListener('click', onNo);
      dlg.close();
      resolve(ok);
    };
    const onYes = (): void => done(true);
    const onNo = (): void => done(false);
    yes.addEventListener('click', onYes);
    no.addEventListener('click', onNo);
    dlg.showModal();
  });
}

/** The 撮影: after the delay, takes the number of frames set in 撮影枚数 at the FPS set in 撮影FPS. */
async function capture(index: number): Promise<void> {
  const cls = classes[index];
  if (!cls || capturing || !running) return;
  const { delay, fps, count } = captureSettings();
  capturing = true;
  renderClasses();
  try {
    for (let s = Math.ceil(delay); s > 0 && running; s--) {
      setCountdown(`${s}`);
      await sleep(1000);
    }
    setCountdown(null);
    const interval = 1000 / fps;
    for (let n = 0; n < count && running; n++) {
      await sleep(interval);
      cls.samples.push(snapshot());
      setStatus(`「${cls.name}」を撮影中… ${n + 1} / ${count}`);
      renderDetail();
    }
    setStatus(`「${cls.name}」に ${cls.samples.length} 枚あります。`);
    scheduleSave();
  } finally {
    capturing = false;
    setCountdown(null);
    resetModelIfChanged();
  }
}

/** A recording changes the photos, so a trained model no longer matches them. */
function resetModelIfChanged(): void {
  if (trained) resetModel();
  else renderClasses();
}

function deleteSelected(): void {
  const cls = openIndex !== null ? classes[openIndex] : undefined;
  if (!cls || selected.size === 0) return;
  cls.samples = cls.samples.filter((_, i) => !selected.has(i));
  selected.clear();
  resetModel();
  scheduleSave();
}

async function deleteAll(): Promise<void> {
  const cls = openIndex !== null ? classes[openIndex] : undefined;
  if (!cls) return;
  if (!await askConfirm(`「${cls.name}」の撮影 ${cls.samples.length} 枚を、すべて削除します。`)) return;
  cls.samples = [];
  selected.clear();
  resetModel();
  scheduleSave();
}

async function deleteClass(): Promise<void> {
  if (openIndex === null) return;
  const cls = classes[openIndex];
  if (!cls || !await askConfirm(`「${cls.name}」を削除します。撮影も消えます。`)) return;
  classes.splice(openIndex, 1);
  openIndex = null;
  selected.clear();
  resetModel();
  scheduleSave();
}

// ---- training and preview ----

async function train(): Promise<void> {
  const btn = $<HTMLButtonElement>('trainBtn');
  btn.disabled = true;
  setPreview(false);
  try {
    const labels = classes.map(c => c.name);
    const name = cleanName($<HTMLInputElement>('modelName').value);
    const model = await tmImage.createTeachable({
      labels,
      packageName: '@teachablemachine/image',
      packageVersion: '0.8.6',
      tmVersion: '0.8.6',
      tfjsVersion: tf.version.tfjs,
      modelName: name
    });
    model.setLabels(labels);
    model.setName(name);
    for (let i = 0; i < classes.length; i++) {
      for (const sample of classes[i]?.samples ?? []) {
        await model.addExample(i, sample);
      }
      $('trainInfo').textContent = `サンプルを準備中（${i + 1} / ${classes.length}）`;
    }
    const epochs = Math.max(1, Math.round(Number($<HTMLInputElement>('epochs').value) || 50));
    const learningRate = Number($<HTMLInputElement>('lr').value) || 0.001;
    const batchSize = Math.max(1, Math.round(Number($<HTMLInputElement>('batch').value) || 16));
    const denseUnits = Math.max(8, Math.round(Number($<HTMLInputElement>('units').value) || 100));
    await model.train(
      { denseUnits, epochs, learningRate, batchSize },
      { onEpochEnd: epoch => { $('trainInfo').textContent = `学習中… エポック ${epoch + 1} / ${epochs}`; } }
    );
    teachable = model;
    trained = true;
    $('trainInfo').textContent = '学習が終わりました。「プレビュー」で確認し、④の「書き出し」で保存できます';
    setPreview(true);
  } catch (e) {
    setStatus(`学習に失敗しました: ${errorText(e)}`);
  } finally {
    renderClasses();
  }
}

// ---- export ----

function updateDestInfo(): void {
  const idb = $<HTMLSelectElement>('optDest').value === 'idb';
  $('destInfo').textContent = idb ? 'このブラウザの IndexedDB に保存します。' : 'model.json・weights.bin・metadata.json をダウンロードします。';
}

async function exportModel(): Promise<void> {
  if (!teachable) { setStatus('先に学習してください。'); return; }
  const name = cleanName($<HTMLInputElement>('modelName').value);
  if ($<HTMLSelectElement>('optDest').value === 'idb') {
    await teachable.save(`${SCHEME}${PREFIX}${name}`);
    localStorage.setItem(META_PREFIX + PREFIX + name, JSON.stringify(teachable.getMetadata()));
    setStatus(`IndexedDB に「${PREFIX}${name}」として保存しました。`);
  } else {
    await teachable.save(`downloads://${name}`);
    setStatus(`「${name}」の3ファイルを書き出しました。`);
  }
}

// ---- saved models dialog ----

async function openSaved(): Promise<void> {
  const list = $('savedList');
  const all = await tf.io.listModels();
  const items = Object.entries(all)
    .filter(([url]) => url.startsWith(`${SCHEME}${PREFIX}`))
    .map(([url, info]) => ({ url, name: url.slice(SCHEME.length), info }))
    .sort((a, b) => b.info.dateSaved.getTime() - a.info.dateSaved.getTime());
  $('savedEmpty').hidden = items.length > 0;
  list.replaceChildren(...items.map(item => {
    const li = document.createElement('li');
    li.className = 'saved-item';
    const main = document.createElement('div');
    main.className = 'saved-main';
    const name = document.createElement('div');
    name.className = 'saved-name';
    name.textContent = item.name.slice(PREFIX.length);
    const meta = document.createElement('div');
    meta.className = 'saved-meta';
    meta.textContent = `${item.info.dateSaved.toLocaleString()} ・ ${Math.max(1, Math.round(((item.info.modelTopologyBytes ?? 0) + (item.info.weightDataBytes ?? 0)) / 1024))} KB`;
    main.append(name, meta);
    const actions = document.createElement('div');
    actions.className = 'saved-actions';
    const del = document.createElement('button');
    del.className = 'link danger';
    del.textContent = '削除';
    del.addEventListener('click', async () => {
      if (!await askConfirm(`「${name.textContent ?? ''}」を削除します。元に戻せません。`)) return;
      await tf.io.removeModel(item.url);
      localStorage.removeItem(META_PREFIX + item.name);
      await openSaved();
    });
    actions.append(del);
    li.append(main, actions);
    return li;
  }));
  $<HTMLDialogElement>('savedDlg').showModal();
}

// ---- sessions ----

function scheduleSave(): void {
  if (!sessionId || !sessionReady) return;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => { void saveSession(); }, SAVE_DELAY_MS);
}

async function saveSession(): Promise<void> {
  if (!sessionId) return;
  const data: StoredSession = {
    colorNext,
    classes: classes.map(c => ({ name: c.name, color: c.color, samples: c.samples.map(s => s.toDataURL('image/jpeg', 0.9)) }))
  };
  await kvPut(SESSION_DB, sessionId, data);
}

function canvasFromUrl(url: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = SIZE;
      c.height = SIZE;
      c.getContext('2d')?.drawImage(img, 0, 0, SIZE, SIZE);
      resolve(c);
    };
    img.onerror = () => reject(new Error('画像を読み込めませんでした'));
    img.src = url;
  });
}

async function restoreSession(id: string): Promise<void> {
  const data = await kvGet<StoredSession>(SESSION_DB, id);
  for (const c of data?.classes ?? []) {
    classes.push({ name: c.name, color: c.color, samples: await Promise.all(c.samples.map(canvasFromUrl)) });
  }
  colorNext = data?.colorNext ?? classes.length;
  sessionId = id;
  sessionReady = true;
}

// ---- start ----

function start(): void {
  const params = new URLSearchParams(location.search);
  if (params.get('back') === '1') $('backLink').hidden = false;
  initThemeToggle($<HTMLButtonElement>('themeBtn'));

  const session = params.get('session')?.trim().slice(0, 40) || null;
  if (session) {
    const heading = document.querySelector('h1');
    if (heading) heading.textContent += ` · ${session}`;
    $<HTMLInputElement>('modelName').value = cleanName(session);
    restoreSession(session).then(() => renderClasses()).catch(e => {
      setStatus(`セッションを読み込めませんでした（保存は止めています）: ${errorText(e)}`);
    });
  }

  $('startBtn').addEventListener('click', () => { void startCamera(); });
  $('stopBtn').addEventListener('click', stopCamera);
  $('cfgBtn').addEventListener('click', () => {
    const panel = $('cfgPanel');
    panel.hidden = !panel.hidden;
    $('cfgBtn').setAttribute('aria-expanded', String(!panel.hidden));
  });
  $('trainCfgBtn').addEventListener('click', () => {
    const panel = $('trainCfgPanel');
    panel.hidden = !panel.hidden;
    $('trainCfgBtn').setAttribute('aria-expanded', String(!panel.hidden));
  });
  $('addClass').addEventListener('click', addClass);
  $('dlgRec').addEventListener('click', () => { if (openIndex !== null) void capture(openIndex); });
  $('dlgRename').addEventListener('click', () => {
    const input = $<HTMLInputElement>('dlgNameInput');
    const name = $('dlgName');
    if (openIndex === null) return;
    input.value = classes[openIndex]?.name ?? '';
    input.hidden = false;
    name.hidden = true;
    input.focus();
    input.addEventListener('change', () => {
      input.hidden = true;
      name.hidden = false;
      if (openIndex !== null) rename(openIndex, input.value);
    }, { once: true });
  });
  $('dlgSelectAll').addEventListener('click', () => {
    const cls = openIndex !== null ? classes[openIndex] : undefined;
    if (!cls) return;
    cls.samples.forEach((_, i) => selected.add(i));
    renderDetail();
  });
  $('dlgDeselect').addEventListener('click', () => { selected.clear(); renderDetail(); });
  $('dlgDelSel').addEventListener('click', deleteSelected);
  $('dlgClearAll').addEventListener('click', () => { void deleteAll(); });
  $('dlgDelClass').addEventListener('click', () => { void deleteClass(); });
  $('dlgClose').addEventListener('click', () => { openIndex = null; selected.clear(); renderClasses(); });

  $('trainBtn').addEventListener('click', () => { void train(); });
  $('previewBtn').addEventListener('click', () => { if (teachable) setPreview(!previewOn); });
  $('optDest').addEventListener('change', updateDestInfo);
  $('exportBtn').addEventListener('click', () => { void exportModel(); });
  $('savedBtn').addEventListener('click', () => { void openSaved(); });
  $('savedClose').addEventListener('click', () => $<HTMLDialogElement>('savedDlg').close());
  updateDestInfo();
  renderClasses();
}

start();
