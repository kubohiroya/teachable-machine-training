// Training: turns the recorded samples into examples, trains the classifier, and offers a preview.
import { state } from '../core/state';
import { ensurePoseRuntime } from './poseRuntime';
import { messageOf } from '../core/errors';
import { $, setStatus } from '../ui/dom';
import { nextFrame, setBusy } from '../ui/busy';
import { saveAs } from './modelStore';
import { refresh } from '../ui/refresh';
import { t } from '../i18n';

export async function train(): Promise<void> {
  const trainBtn = $<HTMLButtonElement>('trainBtn');
  trainBtn.disabled = true;
  setBusy(trainBtn, true);
  $<HTMLButtonElement>('exportBtn').disabled = true;
  state.trained = false;
  state.previewOn = false;
  state.jobCancel = false;
  const prow = $('trainRow');
  const prog = $<HTMLProgressElement>('prog');
  const ptxt = $('progTxt');
  const cbtn = $<HTMLButtonElement>('trainCancel');
  prow.hidden = false;
  cbtn.hidden = false;
  cbtn.disabled = false;
  setStatus('');
  ptxt.textContent = '';
  prog.removeAttribute('value');
  $('trainInfo').textContent = t('train.running');
  try {
    await nextFrame();
    const tp = await ensurePoseRuntime();
    tp.examples = [];
    tp.setLabels(state.classes.map(c => c.name));
    // stage 1: turn the recorded samples into training examples (cancellable between samples)
    const total = state.classes.reduce((n, c) => n + c.samples.length, 0);
    let done = 0;
    prog.max = total;
    prog.value = 0;
    ptxt.textContent = t('train.prepare', { done: 0, total });
    let lastPaint = performance.now();
    for (const [y, cls] of state.classes.entries()) {
      for (const s of cls.samples) {
        if (state.jobCancel) break;
        await tp.addExample(y, s.x);
        done++;
        prog.value = done;
        ptxt.textContent = t('train.prepare', { done, total });
        if (performance.now() - lastPaint > 80) {   // let the progress bar repaint now and then
          await nextFrame();
          lastPaint = performance.now();
        }
      }
      if (state.jobCancel) break;
    }
    if (!state.jobCancel) {
      // stage 2: training (cancel = stopTraining, which ends the fit early)
      const epochs = Math.max(1, +$<HTMLInputElement>('epochs').value || 50);
      prog.max = epochs;
      prog.value = 0;
      ptxt.textContent = t('train.epoch', { done: 0, total: epochs });
      // TM Pose otherwise reuses the first prepared dataset across training runs.
      tp.prepare();
      await tp.train({
        denseUnits: +$<HTMLInputElement>('units').value || 100,
        epochs,
        learningRate: +$<HTMLInputElement>('lr').value || 0.001,
        batchSize: +$<HTMLInputElement>('batch').value || 16
      }, {
        onEpochEnd: (epoch, logs) => {
          if (state.jobCancel) return;
          prog.value = epoch + 1;
          ptxt.textContent = t('train.epoch', { done: epoch + 1, total: epochs });
          const acc = logs ? (logs['acc'] ?? logs['accuracy'] ?? 0) : 0;
          $('trainInfo').textContent = t('train.epochInfo', { done: epoch + 1, total: epochs, acc: (acc * 100).toFixed(0) });
        }
      });
      if (!state.jobCancel) {
        state.trained = true;
        prog.value = epochs;
        ptxt.textContent = t('train.done');
        // nothing is written automatically: 「プレビュー」 checks the model, 「書き出し」 in step 4 saves it
        $('trainInfo').textContent = t(state.running ? 'train.doneInfo' : 'train.doneWithoutCamera');
        // URL option save=<name>: write the model to IndexedDB under that name
        if (state.autoSaveName) {
          try {
            await saveAs(state.autoSaveName);
            setStatus(t('saved.savedAs', { name: state.autoSaveName }));
          } catch (e) {
            setStatus(t('saved.failed', { message: messageOf(e) }));
          }
        }
      }
    }
    if (state.jobCancel) {
      state.trained = false;
      ptxt.textContent = t('train.cancelled');
      $('trainInfo').textContent = t('train.cancelledInfo');
    }
  } catch (e) {
    state.trained = false;
    ptxt.textContent = t('train.failed');
    $('trainInfo').textContent = t('train.failedInfo');
    setStatus(t('train.failedStatus', { message: messageOf(e) }));
  } finally {
    setBusy(trainBtn, false);
    cbtn.hidden = true;
    refresh();
  }
}

export function initTraining(): void {
  $('trainBtn').addEventListener('click', () => { void train(); });
  $('trainCancel').addEventListener('click', () => {
    state.jobCancel = true;
    $<HTMLButtonElement>('trainCancel').disabled = true;
    $('progTxt').textContent = t('train.cancelling');
    void state.tp?.stopTraining?.()?.catch(() => undefined);
  });
  $('previewBtn').addEventListener('click', () => {
    state.previewOn = !state.previewOn;
    refresh();
  });
}
