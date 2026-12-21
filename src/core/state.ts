// The app's mutable state in one place. The UI and app layers read and write it; nothing else keeps its own copy.
import { t } from '../i18n';
import type { ClassItem, Cfg, LoadedModel, RecSession, Sample, TmPoseTeachable } from './types';
import type { Bytes } from './zip';

export interface AppState {
  classes: ClassItem[];
  colorNext: number;
  /** Show whether the upper body is in frame (profile option). */
  framing: boolean;
  /** A model loaded from IndexedDB for preview, or null. */
  loaded: LoadedModel | null;
  /** The model files of a project that was loaded (model/ entries), kept while the samples stay the same. */
  bundleModel: { entries: Array<[string, Bytes]>; signature: string } | null;
  /** Name to save to after each successful training (URL option save=), or null. */
  autoSaveName: string | null;
  /** TM Pose teachable model, shared by training and camera preview. */
  tp: TmPoseTeachable | null;
  running: boolean;
  trained: boolean;
  /** The プレビュー button is pressed (only possible after training). */
  previewOn: boolean;
  video: HTMLVideoElement | null;
  /** Class currently being recorded into. */
  recording: ClassItem | null;
  recSession: RecSession | null;
  /** The 撮影 button is held down. */
  pressHeld: boolean;
  /** Last sample picked in the class detail, shown over the camera. */
  lastPicked: Sample | null;
  camPromise: Promise<void> | null;
  camStarting: boolean;
  /** Last time a pose was found (for the 0.5 s bounce before the warning). */
  lastPoseAt: number;
  /** Increments on each start/stop so a stale frame loop stops itself. */
  loopToken: number;
  /** Class shown in the class detail panel. */
  dlgClass: ClassItem | null;
  selected: Set<Sample>;
  cfg: Cfg | null;
  /** Set by the training cancel button. */
  jobCancel: boolean;
  /** Set by the export cancel button. */
  exportCancel: boolean;
  confirmFn: (() => void) | null;
}

export const state: AppState = {
  framing: false,
  loaded: null,
  bundleModel: null,
  autoSaveName: null,
  classes: [],
  colorNext: 0,
  tp: null,
  running: false,
  trained: false,
  previewOn: false,
  video: null,
  recording: null,
  recSession: null,
  pressHeld: false,
  lastPicked: null,
  camPromise: null,
  camStarting: false,
  lastPoseAt: 0,
  loopToken: 0,
  dlgClass: null,
  selected: new Set<Sample>(),
  cfg: null,
  jobCancel: false,
  exportCancel: false,
  confirmFn: null
};

/** The class with this name, or undefined. */
export function classByName(name: string): ClassItem | undefined {
  return state.classes.find(c => c.name === name);
}

/** Colour of a class by name (grey when it does not exist). */
export function colorOf(name: string): string {
  const c = classByName(name);
  return c ? c.color : '#666';
}

/** The TM Pose runtime, or an error if initialization has not completed. */
export function requireTp(): TmPoseTeachable {
  if (!state.tp) throw new Error(t('export.notReady'));
  return state.tp;
}
