// Options given in the page URL, e.g. ?profile=kyozai&delay=2&classes=立つ,座る&hide=trainSettings
// Parsed once at startup. Precedence for capture settings: profile < preset < individual values.
// Only the keys present in the URL override the saved values.
import { PRESETS, type PresetKey } from './constants';
import type { RawCfg } from './settings';

export const MAX_CLASSES = 12;
export const MAX_NAME_LENGTH = 40;

/** Parts of the page that can be hidden (hide=…, or by a profile). */
export const PARTS = ['settings', 'trainSettings', 'classEdit', 'samples', 'save', 'project'] as const;
export type Part = (typeof PARTS)[number];

interface Profile {
  /** Parts hidden by the profile. */
  hide: Part[];
  /** Class names used when the URL gives none. */
  classes: string[];
  /** Capture settings. */
  cfg: RawCfg;
  /** Show whether the upper body is fully in frame. */
  framing: boolean;
  /** Label of the save button. */
  submit: string;
}

/**
 * kyozai: the classroom version. Fixed classes, no settings or class editing, one save button.
 * Capture defaults (3 s countdown, 2 FPS, 20 frames, pose frames only) can be changed with the individual arguments.
 */
export const PROFILES: Record<string, Profile> = {
  kyozai: {
    hide: ['settings', 'trainSettings', 'classEdit', 'samples', 'save', 'project'],
    classes: ['気をつけ→決めポーズ', '断られたとき', 'そのほか'],
    cfg: { delay: 3, fps: 2, count: 20, poseOnly: true },
    framing: true,
    submit: 'この求婚者に登録'
  }
};

export type ProfileName = keyof typeof PROFILES;

export interface LaunchParams {
  /** Capture settings from the URL (profile, then preset, then individual values). */
  cfg: RawCfg;
  /** Class names in the order given, or null when neither the URL nor a profile names any. */
  classes: string[] | null;
  /** Hidden parts. */
  hide: Part[];
  framing: boolean;
  /** Label of the save button, or null for the default. */
  submit: string | null;
  /** Profile name, used to keep its saved data apart from the default page. */
  profile: string | null;
  /** model=<name>: the model name field. */
  modelName: string | null;
  /** load=<name>: a saved model to load for the preview at startup. */
  loadName: string | null;
  /** save=<name>: save to IndexedDB under this name after each training. */
  saveName: string | null;
  /** session=<name>: a separate working set (for example one suitor). Its classes and samples are kept in IndexedDB. */
  session: string | null;
}

const PRESET_KEYS = Object.keys(PRESETS) as PresetKey[];

function parseFlag(v: string): boolean | undefined {
  const s = v.trim().toLowerCase();
  if (['1', 'true', 'on', 'yes'].includes(s)) return true;
  if (['0', 'false', 'off', 'no'].includes(s)) return false;
  return undefined;
}

/** Comma-separated names: trimmed, empty and duplicate names dropped, capped in count and length. */
export function parseClassNames(v: string): string[] {
  const names: string[] = [];
  for (const raw of v.split(',')) {
    const name = raw.trim().slice(0, MAX_NAME_LENGTH);
    if (name && !names.includes(name)) names.push(name);
    if (names.length >= MAX_CLASSES) break;
  }
  return names;
}

/** Comma-separated part names; unknown names are ignored. */
export function parseParts(v: string): Part[] {
  const wanted = v.split(',').map(s => s.trim());
  return PARTS.filter(p => wanted.includes(p));
}

/** A non-empty text parameter, or null. */
function nameParam(q: URLSearchParams, key: string): string | null {
  const v = (q.get(key) ?? '').trim();
  return v ? v : null;
}

/** session=<name>: trimmed and capped in length. Unlike model names, any characters are kept. */
function sessionParam(q: URLSearchParams): string | null {
  const v = (q.get('session') ?? '').trim().slice(0, 40);
  return v ? v : null;
}

export function parseLaunchParams(search: string): LaunchParams {
  const q = new URLSearchParams(search);
  const cfg: RawCfg = {};

  const profileName = q.get('profile');
  const profile = profileName && Object.prototype.hasOwnProperty.call(PROFILES, profileName) ? PROFILES[profileName as ProfileName] : null;
  if (profile) Object.assign(cfg, profile.cfg);

  const preset = q.get('preset');
  if (preset && (PRESET_KEYS as string[]).includes(preset)) {
    Object.assign(cfg, PRESETS[preset as PresetKey]);
  }
  // a non-numeric delay or fps is ignored, so the saved or preset value stays
  for (const key of ['delay', 'fps'] as const) {
    const v = q.get(key);
    if (v !== null && v.trim() !== '' && Number.isFinite(Number(v))) cfg[key] = v;
  }
  if (q.has('count')) cfg.count = q.get('count');   // empty = hold to record
  if (q.has('poseOnly')) {
    const flag = parseFlag(q.get('poseOnly') ?? '');
    if (flag !== undefined) cfg.poseOnly = flag;
  }

  const names = q.get('classes');
  const given = names === null ? [] : parseClassNames(names);
  const classes = given.length > 0 ? given : profile?.classes ?? null;

  const hide = new Set<Part>(profile?.hide ?? []);
  for (const p of parseParts(q.get('hide') ?? '')) hide.add(p);

  return {
    cfg,
    classes,
    hide: PARTS.filter(p => hide.has(p)),
    framing: profile?.framing ?? false,
    submit: q.get('submit') || profile?.submit || null,
    profile: profile ? (profileName as string) : null,
    modelName: nameParam(q, 'model'),
    loadName: nameParam(q, 'load'),
    saveName: nameParam(q, 'save'),
    session: sessionParam(q)
  };
}
