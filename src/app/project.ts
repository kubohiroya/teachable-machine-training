// Save and load buttons of the project: the ZIP download, the IndexedDB copy, and loading a ZIP or an older JSON file.
import { applyProject, projectZip, sampleSignature, type ProjectFile } from './bundle';
import { cleanModelName } from '../core/savedModels';
import { putProject, restoreModelFiles } from '../core/bundle';
import { messageOf } from '../core/errors';
import { readZip } from '../core/unzip';
import { state } from '../core/state';
import { type Bytes } from '../core/zip';
import { $, downloadBlob, setStatus } from '../ui/dom';
import { nextFrame, setBusy } from '../ui/busy';
import { t } from '../i18n';
import { modelName } from './exporter';
import { loadForPreview } from './modelStore';

/** Restores a model that came with a project, so it can be previewed and saved again. */
async function restoreBundleModel(d: ProjectFile, files: ReadonlyMap<string, Bytes>): Promise<void> {
  const entries = [...files].filter(([k]) => k.startsWith('model/'));
  if (!entries.some(([k]) => k === 'model/model.json')) return;
  const name = cleanModelName(d.modelName ?? '') || 'pose-model';
  await restoreModelFiles(name, files);
  state.bundleModel = { entries, signature: sampleSignature() };
  await loadForPreview(name);
}

/** Loads a project given as a ZIP (with photos and maybe a model) or as the older JSON file. */
export async function loadProjectBlob(blob: Blob): Promise<void> {
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  const isZip = head[0] === 0x50 && head[1] === 0x4b;   // "PK"
  if (isZip) {
    const files = await readZip(blob);
    const pj = files.get('project.json');
    if (!pj) throw new Error(t('project.badFormat'));
    const d = JSON.parse(new TextDecoder().decode(pj)) as ProjectFile;
    applyProject(d, files);
    await restoreBundleModel(d, files);
  } else {
    applyProject(JSON.parse(await blob.text()) as ProjectFile);
  }
}

export function initProject(): void {
  $('projSave').addEventListener('click', async () => {
    const btn = $<HTMLButtonElement>('projSave');
    setBusy(btn, true);
    btn.disabled = true;
    try {
      await nextFrame();   // the spinner paints before the samples are serialised
      const name = modelName();
      downloadBlob(await projectZip(), `${name}-project.zip`);
      setStatus(t('project.saved', { name }));
    } catch (e) {
      setStatus(t('project.failed', { message: messageOf(e) }));
    } finally {
      setBusy(btn, false);
      btn.disabled = false;
    }
  });
  $('projSaveIdb').addEventListener('click', async () => {
    const btn = $<HTMLButtonElement>('projSaveIdb');
    setBusy(btn, true);
    btn.disabled = true;
    try {
      await nextFrame();
      const name = modelName();
      await putProject(name, await projectZip());
      setStatus(t('project.savedIdb', { name }));
    } catch (e) {
      setStatus(t('project.failed', { message: messageOf(e) }));
    } finally {
      setBusy(btn, false);
      btn.disabled = false;
    }
  });
  $('projLoadBtn').addEventListener('click', () => { $('projFile').click(); });
  $('projFile').addEventListener('change', async e => {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    try {
      await loadProjectBlob(f);
      const samples = state.classes.reduce((n, c) => n + c.samples.length, 0);
      setStatus(t('project.loaded', { classes: state.classes.length, samples }));
    } catch (err) {
      setStatus(t('project.failed', { message: messageOf(err) }));
    }
    input.value = '';
  });
}
