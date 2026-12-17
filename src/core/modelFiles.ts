// Takes the trained classifier out of TM Pose as the three files the extension reads:
// model.json, weights.bin and metadata.json.
import { t } from '../i18n';
import { requireTp } from './state';
import { captureModelFiles, type ModelFiles } from './modelCapture';

export { modelJsonOf, type ModelFiles } from './modelCapture';

export function collectModel(): Promise<ModelFiles> {
  const tp = requireTp();
  return captureModelFiles(h => tp.model.save(h), tp.getMetadata(), t('export.modelMissing'));
}
