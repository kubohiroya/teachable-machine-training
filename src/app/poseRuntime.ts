import { useFastestBackend } from '../core/backend';
import { state } from '../core/state';
import type { TmPoseTeachable } from '../core/types';
import { $ } from '../ui/dom';

let pending: Promise<TmPoseTeachable> | null = null;

// Training restored features and starting a preview share one classifier, even when started together.
export async function ensurePoseRuntime(): Promise<TmPoseTeachable> {
  if (state.tp) return state.tp;
  if (pending) return pending;
  pending = createRuntime();
  try {
    state.tp = await pending;
    return state.tp;
  } finally {
    pending = null;
  }
}

async function createRuntime(): Promise<TmPoseTeachable> {
  await useFastestBackend();
  return tmPose.createTeachable({
    labels: state.classes.map(c => c.name),
    packageName: '@teachablemachine/pose',
    packageVersion: '0.8.6',
    tmVersion: '0.8.6',
    tfjsVersion: tf.version.tfjs,
    modelName: $<HTMLInputElement>('modelName').value || 'pose-model'
  });
}
