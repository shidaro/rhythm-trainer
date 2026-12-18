import { generatedExercise, LENGTHS, METERS, optionError, patterns } from '../core/generator';
import type { Generated } from '../core/generator';
import { load, save } from './storage';

const KEY = 'rt.generator.v1';

export function saveGenerated(last: Generated) {
  save(KEY, last);
}

// Keep only the most recent score sheet. A later algorithm change must not alter it.
export function loadGenerated(): Generated | null {
  const saved = load<Generated | null>(KEY, null);
  if (!saved) return null;
  try {
    const { meter, bars, bpm, groups, rests } = saved.options;
    if (
      !METERS.includes(meter) ||
      !LENGTHS.includes(bars) ||
      !Number.isInteger(bpm) ||
      bpm < 40 ||
      bpm > 200 ||
      !Array.isArray(groups) ||
      !groups.every((g) => Object.hasOwn(patterns(meter), g) && patterns(meter)[g]) ||
      typeof rests !== 'boolean' ||
      optionError(saved.options)
    )
      return null;
    if (!saved.source.startsWith(meter + ':') || saved.source.length > 4096) return null;
    const { rhythm } = generatedExercise(saved);
    if (rhythm.measures.length !== bars || rhythm.measures.some((bar) => bar.every((n) => n.rest))) return null;
    return saved;
  } catch {
    return null;
  }
}
