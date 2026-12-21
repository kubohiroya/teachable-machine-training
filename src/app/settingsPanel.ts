// Capture settings (⚙️ on step 1) and the training settings toggle (step 3). Presets or custom values.
import { CFG_KEY, PRESETS, type PresetKey } from '../core/constants';
import { DEFAULT_CFG, normalizeCfg, presetKeyOf, type RawCfg } from '../core/settings';
import { state } from '../core/state';
import type { Cfg } from '../core/types';
import { $ } from '../ui/dom';
import { t, type MessageKey } from '../i18n';
import { scoped } from '../core/storageKey';

const PRESET_NAME_KEY: Record<PresetKey, MessageKey> = {
  std: 'camera.preset.std',
  fast: 'camera.preset.fast',
  slow: 'camera.preset.slow'
};

/** The settings in use (set by initSettings). */
export function currentCfg(): Cfg {
  return state.cfg ?? DEFAULT_CFG;
}

function readFields(): Cfg {
  return normalizeCfg({
    poseOnly: $<HTMLInputElement>('cfgPoseOnly').checked,
    delay: $<HTMLInputElement>('cfgDelay').value,
    fps: $<HTMLInputElement>('cfgFps').value,
    count: $<HTMLInputElement>('cfgCount').value,
    faceOpacity: $<HTMLInputElement>('cfgFaceOpacity').value
  });
}

export function setFields(v: Cfg): void {
  $<HTMLInputElement>('cfgDelay').value = String(v.delay);
  $<HTMLInputElement>('cfgFps').value = String(v.fps);
  $<HTMLInputElement>('cfgCount').value = v.count ? String(v.count) : '';
  $<HTMLInputElement>('cfgPoseOnly').checked = v.poseOnly !== false;
  $<HTMLInputElement>('cfgFaceOpacity').value = String(v.faceOpacity);
  $('cfgFaceOpacityValue').textContent = v.faceOpacity + '%';
}

export function renderCfg(): void {
  const cfg = currentCfg();
  $('recHint').textContent = cfg.count >= 1 ? t('dlg.hintCount', { n: cfg.count }) : t('dlg.hintHold');
  $('cfgSummary').textContent = t('camera.summary', {
    delay: cfg.delay,
    fps: cfg.fps,
    count: cfg.count ? cfg.count : t('camera.summaryHold')
  });
  const key = presetKeyOf(cfg);
  $<HTMLSelectElement>('preset').value = key ?? 'custom';
  $('cfgName').textContent = key ? t(PRESET_NAME_KEY[key]) : t('camera.preset.custom');
  try {
    localStorage.setItem(scoped(CFG_KEY), JSON.stringify(cfg));
  } catch {
    // storage unavailable: the settings apply for this visit only
  }
}

function toggleBox(btn: HTMLElement, box: HTMLElement): void {
  box.hidden = !box.hidden;
  btn.setAttribute('aria-expanded', String(!box.hidden));
}

/** `fromUrl`: capture settings given in the page URL; they override the saved values for this visit. */
export function initSettings(fromUrl: RawCfg = {}): void {
  let saved: unknown = null;
  try {
    saved = JSON.parse(localStorage.getItem(scoped(CFG_KEY)) ?? 'null');
  } catch {
    saved = null;
  }
  const base: RawCfg = saved && typeof saved === 'object' ? normalizeCfg(saved as RawCfg) : DEFAULT_CFG;
  state.cfg = Object.keys(fromUrl).length > 0 ? normalizeCfg({ ...base, ...fromUrl }) : normalizeCfg(base);
  setFields(state.cfg);
  renderCfg();

  $('trainCfgBtn').addEventListener('click', () => toggleBox($('trainCfgBtn'), $('trainCfgPanel')));
  $('cfgBtn').addEventListener('click', () => toggleBox($('cfgBtn'), $('cfgPanel')));

  $<HTMLSelectElement>('preset').addEventListener('change', () => {
    const key = $<HTMLSelectElement>('preset').value;
    if (!(key in PRESETS)) return;   // custom: keep the current values
    const p = PRESETS[key as PresetKey];
    // a preset keeps the 'poseOnly' and face-mark choices the user made
    state.cfg = { ...p, poseOnly: currentCfg().poseOnly, faceOpacity: currentCfg().faceOpacity };
    setFields(currentCfg());
    renderCfg();
  });

  (['cfgFaceOpacity', 'cfgDelay', 'cfgFps', 'cfgCount', 'cfgPoseOnly'] as const).forEach(id => {
    $(id).addEventListener('input', () => {
      state.cfg = readFields();
      $('cfgFaceOpacityValue').textContent = currentCfg().faceOpacity + '%';
      renderCfg();
    });
    $(id).addEventListener('change', () => setFields(currentCfg()));   // normalise out-of-range input
  });
}
