// Sound model trainer (separate page, audio.html). The model is a Teachable Machine audio model (speech-commands transfer learning)
// from the TurboWarp runtime. Each class gets one-second recordings from the microphone. Uses the pose page's stylesheet and card layout.
import '../styles/app.css';
import { PALETTE } from '../core/constants';
import { useFastestBackend } from '../core/backend';
import { kvGet, kvPut } from '../core/kvStore';
import { initThemeToggle } from '../core/themeToggle';
import { renderClassCards } from '../ui/classCards';

export {};

interface SpeechTransfer {
  collectExample(label: string, options?: { durationSec?: number }): Promise<void>;
  train(params: { epochs: number; callback?: { onEpochEnd?: (epoch: number) => void | Promise<void> } }): Promise<unknown>;
  listen(callback: (result: { scores: ArrayLike<number> }) => void | Promise<void>,
    options?: { probabilityThreshold?: number; overlapFactor?: number; invokeCallbackOnNoiseAndUnknown?: boolean }): Promise<void>;
  stopListening(): Promise<void>;
  wordLabels(): string[];
  isDatasetEmpty(): boolean;
  serializeExamples(): ArrayBuffer;
  loadExamples(data: ArrayBuffer, append?: boolean): void;
  clearExamples(): void;
  save(url: string): Promise<unknown>;
}

interface SpeechBase {
  ensureModelLoaded(): Promise<void>;
  createTransfer(name: string): SpeechTransfer;
}

declare const speechCommands: { create(variant: string): SpeechBase };

interface AudioClass {
  name: string;
  color: string;
  count: number;
}

/** Prefix for names in IndexedDB, so that audio models do not mix with the image and pose models. */
const PREFIX = 'audio-';
const META_PREFIX = 'webkit-pose-teach-meta-';
const SESSION_DB = 'webkit-audio-sessions';
const SAVE_DELAY_MS = 400;
const PROBABILITY_THRESHOLD = 0.75;

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

let base: SpeechBase | null = null;
let transfer: SpeechTransfer | null = null;
let listening = false;
let capturing = false;
let trained = false;
let openIndex: number | null = null;
let previewOn = false;
let colorNext = 0;
let sessionId: string | null = null;
let sessionReady = false;
let saveTimer: number | undefined;
const classes: AudioClass[] = [];

function setStatus(text: string): void { $('status').textContent = text; }
function setInfo(text: string): void { $('camInfo').textContent = text; }
function errorText(e: unknown): string { return e instanceof Error ? e.message : String(e); }

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Model names keep letters, digits, "_" and "-"; any other character becomes "-" (as on the pose page). */
function cleanName(raw: string): string {
  return raw.trim().replace(/[^\w-]/g, '-') || 'audio-model';
}

/** The recognizer for transfer learning. Created on first use; loads the base model once. */
async function ensureTransfer(): Promise<SpeechTransfer> {
  if (!transfer) {
    if (!base) {
      setInfo('音声の基本モデルを読み込んでいます…');
      await useFastestBackend();
      const created = speechCommands.create('BROWSER_FFT');
      await created.ensureModelLoaded();
      base = created;
    }
    transfer = base.createTransfer(PREFIX + cleanName($<HTMLInputElement>('modelName').value));
  }
  return transfer;
}

// ---- sessions ----

function scheduleSave(): void {
  if (!sessionId || !sessionReady) return;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => { void saveSession(); }, SAVE_DELAY_MS);
}

interface StoredSession {
  classes: AudioClass[];
  colorNext: number;
  examples: ArrayBuffer | null;
}

async function saveSession(): Promise<void> {
  if (!sessionId) return;
  const data: StoredSession = {
    classes: classes.map(c => ({ name: c.name, color: c.color, count: c.count })),
    colorNext,
    examples: transfer && !transfer.isDatasetEmpty() ? transfer.serializeExamples() : null
  };
  await kvPut(SESSION_DB, sessionId, data);
}

async function restoreSession(id: string): Promise<void> {
  const data = await kvGet<StoredSession>(SESSION_DB, id);
  if (data) {
    classes.push(...data.classes.map(c => ({ name: c.name, color: c.color, count: c.count })));
    colorNext = data.colorNext ?? classes.length;
    if (data.examples) {
      const tr = await ensureTransfer();
      tr.loadExamples(data.examples, false);
    }
  }
  sessionId = id;
  sessionReady = true;
}

// ---- microphone, classes, recording ----

async function startMic(): Promise<void> {
  $<HTMLButtonElement>('startBtn').disabled = true;
  try {
    await ensureTransfer();
    $('startBtn').hidden = true;
    $('stopBtn').hidden = false;
    setInfo('マイクの準備ができました。');
  } catch (e) {
    setInfo(`準備できませんでした: ${errorText(e)}`);
  } finally {
    $<HTMLButtonElement>('startBtn').disabled = false;
    renderClasses();
  }
}

async function stopMic(): Promise<void> {
  listening = false;
  if (transfer) await transfer.stopListening();
  $('startBtn').hidden = false;
  $('stopBtn').hidden = true;
  setInfo('停止しました。');
  renderClasses();
}

function renderClasses(): void {
  const detail = $('samplesDlg');
  // park the detail panel outside the card list, so rebuilding the cards does not remove it
  $('panelHome').appendChild(detail);
  if (openIndex !== null && classes[openIndex] === undefined) openIndex = null;
  renderClassCards($('classes'), classes.map(c => ({
    name: c.name, color: c.color, count: c.count, unit: '回', locked: c.count > 0
  })), {
    openIndex,
    detail: openIndex !== null ? detail : null,
    onOpen: i => { openIndex = openIndex === i ? null : i; renderClasses(); },
    onReorder: (from, to) => reorder(from, to),
    onRename: (i, raw) => rename(i, raw)
  });
  $('classesEmpty').hidden = classes.length > 0;
  detail.hidden = openIndex === null;
  if (openIndex !== null) renderDetail();
  const ready = classes.length >= 2 && classes.every(c => c.count > 0);
  $<HTMLButtonElement>('trainBtn').disabled = !ready || capturing;
  $<HTMLButtonElement>('previewBtn').disabled = !trained;
  $<HTMLButtonElement>('exportBtn').disabled = !trained;
  $<HTMLButtonElement>('dlgRec').disabled = !base || capturing;
}

function renderDetail(): void {
  const cls = openIndex !== null ? classes[openIndex] : undefined;
  if (!cls) return;
  $('dlgDot').style.background = cls.color;
  $('dlgName').textContent = cls.name;
  $('dlgCount').textContent = `${cls.count} 回`;
  $<HTMLButtonElement>('dlgDelClass').disabled = cls.count > 0;
}

function reorder(from: number, to: number): void {
  const [moved] = classes.splice(from, 1);
  if (!moved) return;
  classes.splice(to, 0, moved);
  if (openIndex === from) openIndex = to;
  renderClasses();
  scheduleSave();
}

function rename(index: number, raw: string): void {
  const cls = classes[index];
  const name = raw.trim();
  if (!cls) return;
  if (cls.count > 0) { renderClasses(); return; }
  if (!name || classes.some((c, i) => i !== index && c.name === name)) {
    setStatus(name ? `「${name}」はすでにあります。` : 'クラス名を入れてください。');
    renderClasses();
    return;
  }
  cls.name = name;
  scheduleSave();
}

async function deleteClass(): Promise<void> {
  if (openIndex === null) return;
  const cls = classes[openIndex];
  if (!cls || cls.count > 0) {
    setStatus('録音のあるクラスは削除できません。「すべてリセット」を使ってください。');
    return;
  }
  if (!await askConfirm(`「${cls.name}」を削除します。`)) return;
  classes.splice(openIndex, 1);
  openIndex = null;
  renderClasses();
  scheduleSave();
}

function addClass(): void {
  let n = classes.length + 1;
  while (classes.some(c => c.name === `クラス${n}`)) n++;
  classes.push({ name: `クラス${n}`, color: PALETTE[colorNext++ % PALETTE.length] ?? '#666', count: 0 });
  openIndex = classes.length - 1;
  renderClasses();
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

/** Records one-second clips for the class, as many times as set in 回数. */
async function record(index: number): Promise<void> {
  const cls = classes[index];
  if (!cls || capturing) return;
  const total = Math.max(3, Math.min(100, Number($<HTMLInputElement>('count').value) || 10));
  capturing = true;
  renderClasses();
  try {
    const tr = await ensureTransfer();
    for (let n = 0; n < total; n++) {
      setStatus(`「${cls.name}」を録音中… ${n + 1} / ${total}`);
      await tr.collectExample(cls.name, { durationSec: 1 });
      cls.count++;
      renderClasses();
      scheduleSave();
      await sleep(100);
    }
    setStatus(`「${cls.name}」に ${cls.count} 回ぶんあります。`);
  } catch (e) {
    setStatus(`録音に失敗しました: ${errorText(e)}`);
  } finally {
    capturing = false;
    renderClasses();
  }
}

// ---- training and preview ----

async function train(): Promise<void> {
  const btn = $<HTMLButtonElement>('trainBtn');
  btn.disabled = true;
  try {
    const tr = await ensureTransfer();
    await tr.train({
      epochs: Math.max(1, Math.round(Number($<HTMLInputElement>('epochs').value) || 25)),
      callback: { onEpochEnd: epoch => { $('trainInfo').textContent = `学習中… エポック ${epoch + 1} / ${$<HTMLInputElement>('epochs').value}`; } }
    });
    trained = true;
    $('trainInfo').textContent = '学習が終わりました。「プレビュー」で確認し、④の「書き出し」で保存できます';
    setPreview(true);
  } catch (e) {
    setStatus(`学習に失敗しました: ${errorText(e)}`);
  } finally {
    renderClasses();
  }
}

/** Starts or stops the live listening for the preview. */
async function setPreview(on: boolean): Promise<void> {
  previewOn = on;
  $('previewBtn').setAttribute('aria-pressed', String(on));
  $('pvPanel').hidden = !on;
  const tr = transfer;
  if (!tr) return;
  if (on) {
    await tr.listen(result => { showScores(result.scores, tr.wordLabels()); }, {
      probabilityThreshold: PROBABILITY_THRESHOLD,
      overlapFactor: 0.5,
      invokeCallbackOnNoiseAndUnknown: true
    });
    listening = true;
  } else if (listening) {
    await tr.stopListening();
    listening = false;
    $('hint').hidden = true;
  }
}

/** Per-class bars for the latest sound; the words are the model's labels, in the order of the scores. */
function showScores(scores: ArrayLike<number>, words: string[]): void {
  const rows: HTMLElement[] = [];
  let topName = '';
  let topScore = -1;
  words.forEach((word, i) => {
    if (word.startsWith('_')) return;
    const p = scores[i] ?? 0;
    if (p > topScore) { topScore = p; topName = word; }
    const row = document.createElement('div');
    row.className = 'pv-row';
    const head = document.createElement('div');
    head.className = 'pv-head';
    const name = document.createElement('span');
    name.className = 'pv-name';
    const dot = document.createElement('i');
    dot.className = 'dot';
    dot.style.background = classes.find(c => c.name === word)?.color ?? '#666';
    const label = document.createElement('span');
    label.className = 'pv-label';
    label.textContent = word;
    name.append(dot, label);
    const pct = document.createElement('span');
    pct.className = 'pv-pct';
    pct.textContent = `${Math.round(p * 100)}%`;
    head.append(name, pct);
    const track = document.createElement('div');
    track.className = 'pv-track';
    const fill = document.createElement('span');
    fill.className = 'pv-fill';
    fill.style.width = `${Math.round(p * 100)}%`;
    track.append(fill);
    row.append(head, track);
    rows.push(row);
  });
  $('pvList').replaceChildren(...rows);
  const hint = $('hint');
  hint.hidden = topScore < 0;
  hint.textContent = topScore >= 0 ? `${topName}　${Math.round(topScore * 100)}%` : '';
}

// ---- save and export ----

async function saveToBrowser(): Promise<void> {
  if (!transfer || !trained) { setStatus('先に学習してください。'); return; }
  const name = cleanName($<HTMLInputElement>('modelName').value);
  await transfer.save(`indexeddb://${PREFIX}${name}`);
  localStorage.setItem(META_PREFIX + PREFIX + name, JSON.stringify({ labels: transfer.wordLabels(), packageName: '@teachablemachine/audio', packageVersion: '0.8.6' }));
  setStatus(`ブラウザに「${PREFIX}${name}」として保存しました。`);
}

async function exportModel(): Promise<void> {
  if (!transfer || !trained) { setStatus('先に学習してください。'); return; }
  if ($<HTMLSelectElement>('optDest').value === 'idb') {
    await saveToBrowser();
    return;
  }
  const name = cleanName($<HTMLInputElement>('modelName').value);
  await transfer.save(`downloads://${name}`);
  setStatus(`「${name}」のモデルファイルを書き出しました。`);
}

function updateDestInfo(): void {
  const idb = $<HTMLSelectElement>('optDest').value === 'idb';
  $('destInfo').textContent = idb ? 'このブラウザの IndexedDB に保存します。' : 'model.json・weights.bin・metadata.json をダウンロードします。';
}

// ---- saved models dialog ----

declare const tf: { io: { listModels(): Promise<Record<string, { dateSaved: Date; modelTopologyBytes?: number; weightDataBytes?: number }>>; removeModel(url: string): Promise<unknown> } };

async function openSaved(): Promise<void> {
  const list = $('savedList');
  const all = await tf.io.listModels();
  const items = Object.entries(all)
    .filter(([url]) => url.startsWith(`indexeddb://${PREFIX}`))
    .map(([url, info]) => ({ url, name: url.slice('indexeddb://'.length), info }))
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
      localStorage.removeItem(META_PREFIX + item.name.slice('indexeddb://'.length));
      await openSaved();
    });
    actions.append(del);
    li.append(main, actions);
    return li;
  }));
  $<HTMLDialogElement>('savedDlg').showModal();
}

async function reset(): Promise<void> {
  if (!await askConfirm('録音したすべてのクラスとモデルを消します。元に戻せません。')) return;
  if (transfer) transfer.clearExamples();
  if (listening && transfer) await transfer.stopListening();
  listening = false;
  trained = false;
  previewOn = false;
  classes.length = 0;
  $('pvPanel').hidden = true;
  $('hint').hidden = true;
  renderClasses();
  scheduleSave();
  setStatus('リセットしました。');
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
  $('startBtn').addEventListener('click', () => { void startMic(); });
  $('stopBtn').addEventListener('click', () => { void stopMic(); });
  $('addClass').addEventListener('click', addClass);
  $('dlgRec').addEventListener('click', () => { if (openIndex !== null) void record(openIndex); });
  $('dlgDelClass').addEventListener('click', () => { void deleteClass(); });
  $('dlgClose').addEventListener('click', () => { openIndex = null; renderClasses(); });
  $('trainBtn').addEventListener('click', () => { void train(); });
  $('previewBtn').addEventListener('click', () => { if (trained) void setPreview(!previewOn); });
  $('exportBtn').addEventListener('click', () => { void exportModel(); });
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
  $('optDest').addEventListener('change', updateDestInfo);
  updateDestInfo();
  $('savedBtn').addEventListener('click', () => { void openSaved(); });
  $('savedClose').addEventListener('click', () => $<HTMLDialogElement>('savedDlg').close());
  $('resetBtn').addEventListener('click', () => { void reset(); });
  renderClasses();
}

start();
