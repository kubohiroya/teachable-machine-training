// Sample and class <-> JSON-friendly shapes, shared by local storage and the project file.
import type { ClassItem, Sample } from './types';

export interface SerialSample {
  x: number[];
  kp: number[];
  img: string | null;
  at: number | null;
}

export interface SerialClass {
  name: string;
  color: string;
  samples: SerialSample[];
}

export function serializeSample(s: Sample): SerialSample {
  return { x: [...s.x], kp: [...s.kp], img: s.img || null, at: s.at || null };
}

export function serializeClasses(classes: ClassItem[]): SerialClass[] {
  return classes.map(c => ({ name: c.name, color: c.color, samples: c.samples.map(serializeSample) }));
}

export function deserializeSample(s: SerialSample): Sample {
  return { x: new Float32Array(s.x), kp: new Float32Array(s.kp), img: s.img || null, at: s.at || null };
}
