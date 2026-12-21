// Shared types. Nothing in this file touches the DOM at runtime.

/** One recorded pose. */
export interface Sample {
  /** PoseNet embedding (34 numbers) used to train the classifier. */
  x: Float32Array;
  /** 17 keypoints × [x, y, score], normalised to 0..1 of the square. */
  kp: Float32Array;
  /** 128 px JPEG of the frame, or null for samples saved before photos were kept. */
  img: string | null;
  /** Capture time in milliseconds, or null when it was not kept. */
  at: number | null;
}

/** A class (label) and its samples. The `el`… fields are DOM handles set by the class list. */
export interface ClassItem {
  name: string;
  color: string;
  samples: Sample[];
  el?: HTMLElement;
  nameEl?: HTMLElement;
  counter?: HTMLElement;
}

/**
 * Capture settings: start delay (s), frames per second, frames per press (0 = hold to record),
 * and how opaque (0-100 %) the nose, eye and ear marks are on the camera preview.
 */
export interface Cfg {
  delay: number;
  fps: number;
  count: number;
  poseOnly: boolean;
  faceOpacity: number;
}

/** One press of the record button while recording. */
export interface RecSession {
  armedAt: number;
  captured: number;
  last: number;
  count: number;
  handsFree: boolean;
}

/** A PoseNet keypoint: its position in pixels of the estimated canvas, and its confidence. */
export interface Keypoint {
  position: { x: number; y: number };
  score: number;
  part?: string;
}

export interface Pose {
  score: number;
  keypoints: Keypoint[];
}

export interface EstimateResult {
  pose: Pose | null | undefined;
  posenetOutput: Float32Array;
}

export interface ClassPrediction {
  className: string;
  probability: number;
}

export interface TrainParams {
  denseUnits: number;
  epochs: number;
  learningRate: number;
  batchSize: number;
}

export interface TrainCallbacks {
  onEpochEnd?: (epoch: number, logs?: Record<string, number>) => void;
}

/** The parts of a TensorFlow.js model artifact that the extension needs. */
export interface ModelArtifacts {
  modelTopology: unknown;
  format: string;
  generatedBy: string;
  convertedBy?: string | null;
  weightSpecs: unknown[];
  weightData: ArrayBuffer;
}

/** A save handler, as TensorFlow.js expects it. */
export interface IOHandlerLike {
  save(artifacts: ModelArtifacts): Promise<unknown>;
}

/** The subset of the TM Pose `TeachablePoseNet` object this page uses (runtime from the extension). */
export interface TmPoseTeachable {
  examples: unknown[];
  model: { save(handler: IOHandlerLike | string): Promise<unknown> };
  estimatePose(canvas: HTMLCanvasElement, flip: boolean): Promise<EstimateResult>;
  addExample(label: number, x: Float32Array): Promise<void>;
  prepare(): void;
  train(params: TrainParams, callbacks: TrainCallbacks): Promise<void>;
  stopTraining?(): Promise<void>;
  predict(x: Float32Array): Promise<ClassPrediction[]>;
  setLabels(labels: string[]): void;
  setName(name: string): void;
  getMetadata(): Record<string, unknown>;
  save(destination: string): Promise<unknown>;
}

/** Information TensorFlow.js keeps for a saved model. */
export interface StoredModelInfo {
  dateSaved: Date;
  modelTopologyBytes?: number;
  weightDataBytes?: number;
}

/** The part of a TensorFlow.js LayersModel this page uses. */
export interface LayersModelLike {
  save(handler: unknown): Promise<unknown>;
  dispose(): void;
}

export interface TfRuntime {
  setBackend(name: string): Promise<boolean>;
  loadLayersModel(url: unknown): Promise<LayersModelLike & { save(url: string): Promise<unknown> }>;
  ready(): Promise<void>;
  getBackend(): string;
  version: { tfjs: string };
  io: {
    listModels(): Promise<Record<string, StoredModelInfo>>;
    removeModel(url: string): Promise<StoredModelInfo>;
    withSaveHandler(save: (art: ModelArtifacts) => Promise<unknown>): unknown;
    browserFiles(files: File[]): unknown;
  };
}

/** A model read back from IndexedDB, for preview only (it cannot be trained further). */
export interface LoadedPoseModel {
  predict(x: Float32Array): Promise<ClassPrediction[]>;
}

export interface LoadedModel {
  name: string;
  labels: string[];
  model: LoadedPoseModel;
}

export interface TmPoseRuntime {
  createTeachable(metadata: Record<string, unknown>): Promise<TmPoseTeachable>;
  /** Builds a predictor from a model URL and its metadata (an object, or a URL to fetch). */
  load(modelUrl: string, metadata: Record<string, unknown>): Promise<LoadedPoseModel>;
}

export interface GoogleTokenResponse {
  access_token: string;
  expires_in: number;
  error?: string;
}

export interface GoogleTokenClient {
  requestAccessToken(options: { prompt: string }): void;
}

export interface GoogleGis {
  accounts: {
    oauth2: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        callback: (response: GoogleTokenResponse) => void;
        error_callback: (error: { type?: string }) => void;
      }): GoogleTokenClient;
    };
  };
}

// The runtime script (dist/runtime.js of the extension) and the Google sign-in script
// put these on the page before this module runs.
declare global {
  // eslint-disable-next-line no-var
  var tf: TfRuntime;
  // eslint-disable-next-line no-var
  var tmPose: TmPoseRuntime;
  interface Window {
    google?: GoogleGis;
    /** Saved-model API for other pages on this origin (see README). */
    poseModelStore?: {
      /** Sessions (or all of them) as one ZIP: a folder per session with project.json and, when saved, the model files. */
      exportSessions: (names?: string[]) => Promise<Blob>;
      /** The same ZIP, downloaded as sessions.zip. */
      downloadSessions: (names?: string[]) => Promise<void>;
      /** Deletes the named sessions with their saved models, or all of them. Resolves to the number removed. */
      removeSessions: (names?: string[]) => Promise<number>;
      /** Loads a saved model for the preview; resolves to its class names. */
      load: (name: string) => Promise<string[]>;
      /** Saves the trained model under this name; resolves to its indexeddb:// URL. */
      save: (name: string) => Promise<string>;
      list: () => Promise<import('./savedModels').SavedModel[]>;
      remove: (name: string) => Promise<boolean>;
    };
  }
}
