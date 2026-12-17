// Export: writes the trained model to the chosen destination (IndexedDB, Google Drive, ZIP, or three downloads).
import { META_PREFIX } from '../core/constants';
import { cleanModelName } from '../core/savedModels';
import { gdriveSignIn, gdriveUpload } from '../core/drive';
import { messageOf } from '../core/errors';
import { collectModel } from '../core/modelFiles';
import { requireTp, state } from '../core/state';
import { makeZip, type Bytes } from '../core/zip';
import { $, downloadBlob, setStatus } from '../ui/dom';
import { nextFrame, setBusy } from '../ui/busy';
import { refresh } from '../ui/refresh';
import { t } from '../i18n';

/** Saves the trained model to IndexedDB under this name (also used by the API and by the URL option save=). */
export async function saveToIndexedDb(name: string): Promise<void> {
  if (!state.trained) throw new Error(t('saved.needTrained'));
  requireTp().setName(name);
  await requireTp().model.save('indexeddb://' + name);   // classifier weights and topology
  localStorage.setItem(META_PREFIX + name, JSON.stringify(requireTp().getMetadata()));
}

export function modelName(): string {
  return cleanModelName($<HTMLInputElement>('modelName').value) || 'pose-model';
}

/**
 * Three stages: prepare, save, done. Cancel works only before the save stage:
 * downloads, uploads and IndexedDB writes cannot be aborted once started.
 */
export async function writeModel(dest: string): Promise<void> {
  const name = modelName();
  const ex = $<HTMLProgressElement>('exportProg');
  const exTxt = $('exportTxt');
  const cb = $<HTMLButtonElement>('exportCancel');
  const exportBtn = $<HTMLButtonElement>('exportBtn');
  // the spinner shows on the click itself; the work starts after the browser has painted it
  setBusy(exportBtn, true);
  await nextFrame();
  state.exportCancel = false;
  $('exportRow').hidden = false;
  cb.hidden = false;
  cb.disabled = false;
  $<HTMLButtonElement>('exportBtn').disabled = true;
  ex.max = 3;
  ex.value = 1;
  exTxt.textContent = t('export.prepare', { n: 1 });
  // sign-in is started here, before any await, so the click still counts as a user gesture
  const signIn = dest === 'gdrive' ? gdriveSignIn() : null;
  if (signIn) signIn.catch(() => undefined);
  try {
    requireTp().setName(name);
    const token = signIn ? await signIn : null;
    if (state.exportCancel) throw new Error('cancelled');
    ex.value = 2;
    exTxt.textContent = t('export.save');
    cb.disabled = true;
    if (dest === 'idb') {
      await saveToIndexedDb(name);
      $('destInfo').textContent = t('export.destIdb', { name });
      setStatus(t('export.savedIdb', { name }));
    } else if (dest === 'gdrive') {
      if (!token) throw new Error(t('export.gdriveNoScript'));
      const art = await collectModel();
      const fid = await gdriveUpload(name, art, token);
      const url = `https://drive.google.com/drive/folders/${fid}`;
      const info = $('destInfo');
      info.textContent = t('export.destGdrive') + ' ';
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = t('export.openFolder');
      info.appendChild(link);
      setStatus(t('export.savedGdrive', { name }));
    } else if (dest === 'zip') {
      const art = await collectModel();
      const enc = new TextEncoder();
      const files: Array<[string, Bytes]> = [
        ['model.json', enc.encode(art.modelJson)],
        ['weights.bin', new Uint8Array(art.weights)],
        ['metadata.json', enc.encode(art.metadata)]
      ];
      downloadBlob(await makeZip(files), `${name}.zip`);
      $('destInfo').textContent = t('export.destZip', { name });
      setStatus(t('export.savedZip', { name }));
    } else {
      await requireTp().save('downloads://' + name);   // model.json, .bin, metadata.json
      $('destInfo').textContent = t('export.destDownload', { name });
      setStatus(t('export.savedDownload'));
    }
    ex.value = 3;
    exTxt.textContent = t('export.done');
  } catch (e) {
    if (state.exportCancel) {
      exTxt.textContent = t('export.cancelled');
      setStatus(t('export.cancelledStatus'));
    } else {
      exTxt.textContent = t('export.failed');
      setStatus(t('export.failedStatus', { message: messageOf(e) }));
    }
  } finally {
    cb.hidden = true;
    setBusy(exportBtn, false);
    refresh();
  }
}

export function initExport(): void {
  $('exportBtn').addEventListener('click', () => { void writeModel($<HTMLSelectElement>('optDest').value); });
  $('exportCancel').addEventListener('click', () => {
    state.exportCancel = true;
    $('exportTxt').textContent = t('export.cancelling');
  });
  $('optDest').addEventListener('change', refresh);
}
