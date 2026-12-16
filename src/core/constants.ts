// Fixed values. Changing these changes what the extension reads, so keep them in step with it.

/** Keypoint confidence needed to draw or use a keypoint. */
export const MIN_CONF = 0.3;

/** Pairs of keypoint indices that form the skeleton. */
export const EDGES: ReadonlyArray<readonly [number, number]> = [
  [5, 7], [7, 9], [6, 8], [8, 10], [5, 6], [5, 11], [6, 12], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16]
];

/** One colour per class, assigned at creation and kept with the class (also after reordering). */
export const PALETTE = ['#0072B2', '#D55E00', '#009E73', '#8E5BD0', '#B0306A', '#7A5C00', '#1F7A8C', '#C2185B'];

export type PresetKey = 'std' | 'fast' | 'slow';

export const PRESETS: Record<PresetKey, { delay: number; fps: number; count: number }> = {
  std: { delay: 3, fps: 2, count: 20 },   // 標準: about 10 s per press
  fast: { delay: 1, fps: 3, count: 15 },  // すばやく: about 5 s
  slow: { delay: 5, fps: 1, count: 30 }   // じっくり: about 30 s
};

export const CFG_KEY = 'webkit-pose-teach-cfg';
export const CLASSES_KEY = 'webkit-pose-teach-classes';
export const META_PREFIX = 'webkit-pose-teach-meta-';
export const PROJECT_FORMAT = 'webkit-pose-teach-project/2';
export const GDRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
