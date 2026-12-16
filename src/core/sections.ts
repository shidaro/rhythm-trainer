import type { Rhythm } from './rhythm';
import { flatten } from './rhythm';
import type { ScoreResult } from './scoring';
import { mean, stdDev } from './timing';

/** Compare four equal stretches of the score. Anchor early taps to the intended bar. */
export function timingSections(rhythm: Rhythm, result: ScoreResult) {
  const events = flatten(rhythm);
  const bars = rhythm.measures.length;
  return Array.from({ length: 4 }, (_, i) => {
    const start = Math.floor((i * bars) / 4);
    const end = Math.floor(((i + 1) * bars) / 4);
    const notes = result.notes.filter(({ index }) => {
      const bar = events[index].measure;
      return bar >= start && bar < end;
    });
    const deltas = notes.flatMap(({ deviationMs }) => deviationMs === null ? [] : [deviationMs]);
    return {
      first: start + 1,
      last: end,
      total: notes.length,
      count: deltas.length,
      meanMs: deltas.length ? mean(deltas) : null,
      sdMs: deltas.length > 1 ? stdDev(deltas) : null,
    };
  });
}
