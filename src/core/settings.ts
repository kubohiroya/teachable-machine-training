// Capture-setting arithmetic. Pure functions, so the page and the project file read the same rules.
import { PRESETS, type PresetKey } from './constants';
import type { Cfg } from './types';

/** Opacity (%) of the nose, eye and ear marks on the camera preview, unless the user sets another. */
export const DEFAULT_FACE_OPACITY = 10;

export const DEFAULT_CFG: Cfg = { ...PRESETS.std, poseOnly: true, faceOpacity: DEFAULT_FACE_OPACITY };

/** Number clamped to [min, max]; the default when the value is not a number. */
export function num(v: string | number | null | undefined, min: number, max: number, def: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
}

/** 0 or empty: hold the button to record. 1 or more: one press records that many frames. */
export function countOf(v: string | number | null | undefined): number {
  const s = String(v ?? '').trim();
  const n = Math.round(s === '' ? 0 : Number(v));
  return Number.isFinite(n) ? Math.min(200, Math.max(0, n)) : 0;
}

/** Clamp a settings object read from storage or a project file. */
export interface RawCfg {
  delay?: string | number | null;
  fps?: string | number | null;
  count?: string | number | null;
  poseOnly?: unknown;
  faceOpacity?: string | number | null;
}

export function normalizeCfg(raw: RawCfg): Cfg {
  return {
    delay: num(raw.delay, 0, 30, 5),
    fps: num(raw.fps, 0.1, 10, 0.5),
    count: countOf(raw.count),
    poseOnly: raw.poseOnly !== false,
    faceOpacity: Math.round(num(raw.faceOpacity, 0, 100, DEFAULT_FACE_OPACITY))
  };
}

/** The preset whose values match these settings, or null when they are custom. */
export function presetKeyOf(cfg: Cfg): PresetKey | null {
  const keys = Object.keys(PRESETS) as PresetKey[];
  return keys.find(k => PRESETS[k].delay === cfg.delay && PRESETS[k].fps === cfg.fps && PRESETS[k].count === cfg.count) ?? null;
}
