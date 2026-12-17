// Takes a TensorFlow.js model out as the three files the extension reads (model.json, weights.bin, metadata.json),
// through a save handler: nothing is written anywhere. Works with any save(handler) that passes the handler on to
// LayersModel.save (TM Pose model.save, tmImage teachable.save, speech-commands transfer.save).
import type { IOHandlerLike, ModelArtifacts } from './types';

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

export async function captureModelFiles(
  save: (handler: IOHandlerLike) => Promise<unknown>,
  metadata: Record<string, unknown>,
  missingMessage = 'The model could not be taken out.'
): Promise<ModelFiles> {
  const box: { art?: ModelArtifacts } = {};
  await save({
    save: async (art: ModelArtifacts) => {
      box.art = art;
      return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyType: 'JSON' } };
    }
  });
  const a = box.art;
  if (!a) throw new Error(missingMessage);
  return { modelJson: modelJsonOf(a), weights: a.weightData, metadata: JSON.stringify(metadata) };
}
