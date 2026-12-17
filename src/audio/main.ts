// Sound model trainer (separate page, audio.html). The model is a Teachable Machine audio model (speech-commands transfer learning)
// from the TurboWarp runtime. Each class gets one-second recordings from the microphone. Uses the pose page's stylesheet and card layout.
import '../styles/app.css';
import { PALETTE } from '../core/constants';
import { useFastestBackend } from '../core/backend';
import { kvGet, kvPut } from '../core/kvStore';
import { initThemeToggle } from '../core/themeToggle';
import { renderClassCards } from '../ui/classCards';
import { AUDIO_PROJECTS_DB, labelsMatch, modelEntriesOf, modelMetadataOf, modelZipEntries, projectStore, restoreModelFiles } from '../core/bundle';
import { captureModelFiles } from '../core/modelCapture';
import type { IOHandlerLike } from '../core/types';
import { makeZip, type Bytes } from '../core/zip';
import { readZip } from '../core/unzip';
import { initProjectButtons, renderProjectList } from '../ui/projectList';
import { downloadBlob } from '../ui/dom';

export {};

/** Anything that listens and scores sounds: the transfer recognizer, or a model restored from a project. */
interface SpeechRecognizer {
  listen(callback: (result: { scores: ArrayLike<number> }) => void | Promise<void>,
    options?: { probabilityThreshold?: number; overlapFactor?: number; invokeCallbackOnNoiseAndUnknown?: boolean }): Promise<void>;
  stopListening(): Promise<void>;
  wordLabels(): string[];
}

interface SpeechTransfer extends SpeechRecognizer {
  collectExample(label: string, options?: { durationSec?: number }): Promise<void>;
  train(params: { epochs: number; callback?: { onEpochEnd?: (epoch: number) => void | Promise<void> } }): Promise<unknown>;
  isDatasetEmpty(): boolean;
  /** tfjsSpeechCommandsVersion, modelName, timeStamp and wordLabels (what speechCommands.create reads back). */
  getMetadata(): Record<string, unknown>;
  serializeExamples(): ArrayBuffer;
  loadExamples(data: ArrayBuffer, append?: boolean): void;
  clearExamples(): void;
  /** A URL (indexeddb://, downloads://) or a save handler; either goes to LayersModel.save. */
  save(dest: string | IOHandlerLike): Promise<unknown>;
}

interface SpeechBase extends SpeechRecognizer {
  ensureModelLoaded(): Promise<void>;
  createTransfer(name: string): SpeechTransfer;
}

declare const speechCommands: {
  /** With a model URL and metadata (wordLabels), the recognizer uses that model instead of the base vocabulary. */
  create(variant: string, vocabulary?: string, modelUrl?: string, metadata?: Record<string, unknown>): SpeechBase;
};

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
/** Format of project.json in an audio project ZIP. */
const PROJECT_FORMAT = 'webkit-audio-project/1';
const EXAMPLES_FILE = 'examples.bin';
const projects = projectStore(AUDIO_PROJECTS_DB);

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

let base: SpeechBase | null = null;
let transfer: SpeechTransfer | null = null;
let capturing = false;
let trained = false;
let openIndex: number | null = null;
let previewOn = false;
/** The recognizer that is listening for the preview, so that it can be stopped. */
let listener: SpeechRecognizer | null = null;
/** A model restored from a project (for the preview), and its files, kept so that the project can be saved again with it. */
let restored: { recognizer: SpeechBase; entries: Array<[string, Bytes]> } | null = null;
/** sampleSignature() of the recordings the current model (trained or restored) belongs to. */
let modelSignature: string | null = null;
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
  await setPreview(false);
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
  if (restored && modelSignature !== sampleSignature()) dropRestored();
  $<HTMLButtonElement>('previewBtn').disabled = !previewRecognizer();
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
    dropRestored();
    modelSignature = sampleSignature();
    $('trainInfo').textContent = '学習が終わりました。「プレビュー」で確認し、④の「書き出し」で保存できます';
    setPreview(true);
  } catch (e) {
    setStatus(`学習に失敗しました: ${errorText(e)}`);
  } finally {
    renderClasses();
  }
}

/** The recognizer the preview uses: the trained one, else the one restored from a project. */
function previewRecognizer(): SpeechRecognizer | null {
  return trained && transfer ? transfer : restored?.recognizer ?? null;
}

/** Forgets the restored model (the recordings changed, or a new model was trained); stops its preview first. */
function dropRestored(): void {
  if (!restored) return;
  if (listener === restored.recognizer) void setPreview(false);
  restored = null;
}

/** Starts or stops the live listening for the preview. */
async function setPreview(on: boolean): Promise<void> {
  previewOn = on;
  $('previewBtn').setAttribute('aria-pressed', String(on));
  $('pvPanel').hidden = !on;
  if (listener) {
    const was = listener;
    listener = null;
    $('hint').hidden = true;
    await was.stopListening();
  }
  const rec = on ? previewRecognizer() : null;
  if (!rec) return;
  await rec.listen(result => { showScores(result.scores, rec.wordLabels()); }, {
    probabilityThreshold: PROBABILITY_THRESHOLD,
    overlapFactor: 0.5,
    invokeCallbackOnNoiseAndUnknown: true
  });
  listener = rec;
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
  // wordLabels: what speechCommands.create (the extension's tmAudio.load) reads; labels: as on the other pages
  localStorage.setItem(META_PREFIX + PREFIX + name, JSON.stringify(modelMetadata(transfer)));
  setStatus(`ブラウザに「${PREFIX}${name}」として保存しました。`);
}

async function exportModel(): Promise<void> {
  if (!transfer || !trained) { setStatus('先に学習してください。'); return; }
  if ($<HTMLSelectElement>('optDest').value === 'idb') {
    await saveToBrowser();
    return;
  }
  // three files as the extension reads them: model.json (weights in weights.bin) and metadata.json with wordLabels.
  // transfer.save('downloads://…') would give <name>.json and <name>.weights.bin only, without the labels.
  const tr = transfer;
  const files = await captureModelFiles(h => tr.save(h), modelMetadata(tr), 'モデルを取り出せませんでした');
  downloadBlob(new Blob([files.modelJson], { type: 'application/json' }), 'model.json');
  await sleep(300);   // one download at a time: some browsers drop downloads started together
  downloadBlob(new Blob([files.weights], { type: 'application/octet-stream' }), 'weights.bin');
  await sleep(300);
  downloadBlob(new Blob([files.metadata], { type: 'application/json' }), 'metadata.json');
  setStatus(`「${cleanName($<HTMLInputElement>('modelName').value)}」の3ファイル（model.json・weights.bin・metadata.json）を書き出しました。`);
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
      localStorage.removeItem(META_PREFIX + item.name);
      await openSaved();
    });
    actions.append(del);
    li.append(main, actions);
    return li;
  }));
  void renderProjectList({
    store: projects,
    list: $('projectsList'),
    empty: $('projectsEmpty'),
    onLoad: async (blob, info) => { setStatus(`プロジェクト「${info.name}」を${await loadProject(blob)}`); },
    askConfirm,
    setStatus,
    close: () => $<HTMLDialogElement>('savedDlg').close()
  });
  $<HTMLDialogElement>('savedDlg').showModal();
}

// ---- project: classes, recordings, settings and the trained model, as one ZIP (downloaded, or kept in IndexedDB) ----

interface AudioProjectFile {
  format: string;
  colorNext: number;
  modelName: string;
  options: { dest: string };
  recording: { count: number };
  training: { epochs: number };
  classes: AudioClass[];
  /** File with the recordings (serializeExamples()), or null when nothing was recorded. */
  examples: string | null;
  hasModel: boolean;
  /** sampleSignature() of the recordings the included model was trained on. */
  modelSignature?: string;
}

/** The classes and their recording counts: a model belongs to the recordings only while this stays the same. */
function sampleSignature(): string {
  return JSON.stringify(classes.map(c => [c.name, c.count]));
}

/** The metadata written with the model: what speechCommands.create needs (wordLabels), plus labels as on the other pages. */
function modelMetadata(tr: SpeechTransfer): Record<string, unknown> {
  return { ...tr.getMetadata(), labels: tr.wordLabels(), packageName: '@teachablemachine/audio', packageVersion: '0.8.6' };
}

/** The model files for the project: the trained model, or the restored one. None when the model no longer fits the recordings. */
async function projectModelEntries(): Promise<Array<[string, Bytes]>> {
  if (modelSignature !== sampleSignature()) return [];
  if (trained && transfer) {
    const tr = transfer;
    return modelZipEntries(await captureModelFiles(h => tr.save(h), modelMetadata(tr), 'モデルを取り出せませんでした'));
  }
  return restored?.entries ?? [];
}

async function projectZip(): Promise<Blob> {
  const files: Array<[string, Bytes]> = [];
  const examples = transfer && !transfer.isDatasetEmpty() ? transfer.serializeExamples() : null;
  if (examples) files.push([EXAMPLES_FILE, new Uint8Array(examples)]);
  const model = await projectModelEntries();
  const project: AudioProjectFile = {
    format: PROJECT_FORMAT,
    colorNext,
    modelName: $<HTMLInputElement>('modelName').value,
    options: { dest: $<HTMLSelectElement>('optDest').value },
    recording: { count: Number($<HTMLInputElement>('count').value) },
    training: { epochs: Number($<HTMLInputElement>('epochs').value) },
    classes: classes.map(c => ({ name: c.name, color: c.color, count: c.count })),
    examples: examples ? EXAMPLES_FILE : null,
    hasModel: model.length > 0
  };
  if (model.length > 0) project.modelSignature = sampleSignature();
  return makeZip([['project.json', new TextEncoder().encode(JSON.stringify(project))], ...files, ...model]);
}

function setNumber(id: string, v: unknown): void {
  if (typeof v === 'number' && Number.isFinite(v)) $<HTMLInputElement>(id).value = String(v);
}

/**
 * Loads a project ZIP: the classes and recordings replace the current ones, the settings are set, and a model that fits
 * the recordings goes to IndexedDB for the preview. Resolves to the rest of the status text.
 */
async function loadProject(blob: Blob): Promise<string> {
  if (capturing) throw new Error('録音中は読み込めません');
  const files = await readZip(blob);
  const pj = files.get('project.json');
  const d = pj ? JSON.parse(new TextDecoder().decode(pj)) as Partial<AudioProjectFile> : null;
  if (!d || d.format !== PROJECT_FORMAT || !Array.isArray(d.classes)) throw new Error('音声認識のプロジェクトではありません');
  const examples = d.examples ? files.get(d.examples) : undefined;
  if (d.examples && !examples) throw new Error(`録音「${d.examples}」がありません`);
  await setPreview(false);
  // the name first: a recognizer created below is named after it
  if (d.modelName) $<HTMLInputElement>('modelName').value = d.modelName;
  if (examples || transfer) {
    const tr = await ensureTransfer();
    if (!tr.isDatasetEmpty()) tr.clearExamples();
    if (examples) tr.loadExamples(examples.slice().buffer, false);
  }
  classes.splice(0, classes.length, ...d.classes.map((c, i) => ({
    name: String(c.name || `クラス${i + 1}`),
    color: c.color || PALETTE[0] || '#666',
    count: examples ? Math.max(0, Number(c.count) || 0) : 0
  })));
  colorNext = d.colorNext ?? classes.length;
  openIndex = null;
  trained = false;
  restored = null;
  modelSignature = null;
  if (d.options?.dest) { $<HTMLSelectElement>('optDest').value = d.options.dest; updateDestInfo(); }
  setNumber('count', d.recording?.count);
  setNumber('epochs', d.training?.epochs);
  renderClasses();
  scheduleSave();
  const total = classes.reduce((n, c) => n + c.count, 0);
  const summary = `読み込みました（クラス ${classes.length}、録音 ${total} 回）。`;

  const entries = modelEntriesOf(files);
  if (entries.length === 0) return summary + '学習し直してください。';
  const metadata = modelMetadataOf(files);
  const recorded = classes.filter(c => c.count > 0).map(c => c.name);
  const fits = labelsMatch(metadata, recorded, false)
    && (d.modelSignature === undefined || d.modelSignature === sampleSignature());
  if (!fits || !metadata) return summary + 'モデルは録音と合わないため使いませんでした。学習し直してください。';
  const name = PREFIX + cleanName(d.modelName ?? '');
  await restoreModelFiles(name, files);
  const wordLabels = Array.isArray(metadata.wordLabels) ? metadata.wordLabels : metadata.labels;
  const recognizer = speechCommands.create('BROWSER_FFT', undefined, `indexeddb://${name}`, { ...metadata, wordLabels });
  await recognizer.ensureModelLoaded();
  restored = { recognizer, entries };
  modelSignature = sampleSignature();
  renderClasses();
  return summary + `モデルを IndexedDB の「${name}」に戻しました。「プレビュー」で確認できます。`;
}

async function reset(): Promise<void> {
  if (!await askConfirm('録音したすべてのクラスとモデルを消します。元に戻せません。')) return;
  await setPreview(false);
  if (transfer && !transfer.isDatasetEmpty()) transfer.clearExamples();
  trained = false;
  restored = null;
  modelSignature = null;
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
  $('previewBtn').addEventListener('click', () => { if (previewRecognizer()) void setPreview(!previewOn); });
  $('exportBtn').addEventListener('click', () => {
    exportModel().catch(e => setStatus(`書き出しに失敗しました: ${errorText(e)}`));
  });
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
  initProjectButtons({
    store: projects,
    name: () => cleanName($<HTMLInputElement>('modelName').value),
    zip: projectZip,
    load: loadProject,
    setStatus
  });
  renderClasses();
}

start();
