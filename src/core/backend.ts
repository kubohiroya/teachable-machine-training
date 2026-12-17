// Picks the TensorFlow.js backend for the page: WebGPU when the browser has it, else WebGL, else CPU.
// A backend that fails to start is skipped, so the page still works on browsers without WebGPU (or with it switched off).
export async function useFastestBackend(): Promise<string> {
  const candidates = 'gpu' in navigator ? ['webgpu', 'webgl', 'cpu'] : ['webgl', 'cpu'];
  for (const name of candidates) {
    try {
      if (await tf.setBackend(name)) {
        await tf.ready();
        return tf.getBackend();
      }
    } catch {
      // try the next backend
    }
  }
  await tf.setBackend('cpu');
  await tf.ready();
  return tf.getBackend();
}
