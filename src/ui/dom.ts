// DOM helpers. `$` throws when an element the page needs is missing, so the rest of the code can rely on it.

export function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

export function setStatus(text: string): void {
  $('status').textContent = text;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/**
 * Downloads a model as the three files the extension reads: model.json (weights in weights.bin) and metadata.json.
 * LayersModel.save('downloads://<name>') would give <name>.json and <name>.weights.bin only, without the metadata.
 */
export async function downloadModelFiles(files: { modelJson: string; weights: ArrayBuffer; metadata: string }): Promise<void> {
  const pause = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 300));
  downloadBlob(new Blob([files.modelJson], { type: 'application/json' }), 'model.json');
  await pause();   // one download at a time: some browsers drop downloads started together
  downloadBlob(new Blob([files.weights], { type: 'application/octet-stream' }), 'weights.bin');
  await pause();
  downloadBlob(new Blob([files.metadata], { type: 'application/json' }), 'metadata.json');
}
