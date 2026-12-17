// Takes the trained classifier out of TM Pose as the three files the extension reads:
// model.json, weights.bin and metadata.json.
import { t } from '../i18n';
import { requireTp } from './state';
import type { ModelArtifacts } from './types';

export interface ModelFiles {
  modelJson: string;
  weights: ArrayBuffer;
  metadata: string;
}

/** The model.json text for one set of saved artifacts. */
export function modelJsonOf(a: ModelArtifacts): string {
  return JSON.stringify({
    modelTopology: a.modelTopology,
    format: a.format,
    generatedBy: a.generatedBy,
    convertedBy: a.convertedBy,
    weightsManifest: [{ paths: ['weights.bin'], weights: a.weightSpecs }]
  });
}

export async function collectModel(): Promise<ModelFiles> {
  const tp = requireTp();
  const box: { art?: ModelArtifacts } = {};
  await tp.model.save({
    save: async (art: ModelArtifacts) => {
      box.art = art;
      return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyType: 'JSON' } };
    }
  });
  const a = box.art;
  if (!a) throw new Error(t('export.modelMissing'));
  return { modelJson: modelJsonOf(a), weights: a.weightData, metadata: JSON.stringify(tp.getMetadata()) };
}
