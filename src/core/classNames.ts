// Replace the class list with the names given in the URL or by a profile. A class keeps its colour and samples when its name is kept.
import { PALETTE } from './constants';
import { state } from './state';
import type { ClassItem } from './types';

export function applyClassNames(names: string[]): void {
  const previous = state.classes;
  state.classes = names.map((name): ClassItem => {
    const kept = previous.find(c => c.name === name);
    if (kept) return kept;
    return { name, samples: [], color: PALETTE[state.colorNext++ % PALETTE.length] ?? '#666' };
  });
}
