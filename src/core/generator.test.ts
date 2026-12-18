import { expect, it } from 'vitest';
import {
  DEFAULT_GENERATOR,
  LEVELS,
  METERS,
  beatsIn,
  canVary,
  generate,
  generatedExercise,
  optionError,
  patterns,
  preset,
} from './generator';
import type { GeneratorOptions, Group } from './generator';
import { eventTicks, measureTicks, noteOnsets, secondsPerTick, totalTicks } from './rhythm';
import { scoreRhythm } from './scoring';

function seeded(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

it.each(METERS)('fills every bar for all supported group combinations in %s', (meter) => {
  const available = patterns(meter);
  const keys = (Object.keys(available) as Group[]).filter((g) => available[g]);
  const random = seeded(213);
  for (let mask = 1; mask < 2 ** keys.length; mask++) {
    const groups = keys.filter((_, n) => mask & (1 << n));
    for (const rests of [false, true]) {
      const options = { ...DEFAULT_GENERATOR, meter, groups, rests };
      if (optionError(options)) continue;
      const item = generate(options, undefined, random);
      const { rhythm } = generatedExercise(item);
      if (canVary(options)) {
        const first = generate(options, undefined, () => 0);
        const changed = generate(options, first.source, () => 0);
        expect(changed.source).not.toBe(first.source);
        expect(generatedExercise(changed).rhythm.measures).toHaveLength(options.bars);
      }
      expect(rhythm.measures).toHaveLength(options.bars);
      expect(rhythm.measures.flat().some((n) => n.rest)).toBe(rests);
      for (const bar of rhythm.measures) {
        expect(bar.some((n) => !n.rest)).toBe(true);
        expect(bar.reduce((total, n) => total + eventTicks(n), 0)).toBe(measureTicks(rhythm.time));
        if (!groups.includes('triplets')) expect(bar.some((n) => n.triplet)).toBe(false);
        if (!groups.includes('sixteenths')) expect(bar.some((n) => n.value === '16')).toBe(false);
      }
    }
  }
});

it.each(METERS)('supports all levels and accurate duration and scoring in %s', (meter) => {
  for (const level of LEVELS.keys()) {
    const options: GeneratorOptions = { ...preset(meter, level), meter, bars: 32, bpm: 115 };
    const generated = generate(options, undefined, seeded(890));
    const { rhythm, bpm } = generatedExercise(generated);
    expect(totalTicks(rhythm) * secondsPerTick(rhythm, bpm)).toBeCloseTo((32 * beatsIn(meter) * 60) / bpm);
    const notes = noteOnsets(rhythm, bpm, 0);
    expect(
      scoreRhythm(
        notes,
        notes.map((n) => n.time),
        0,
      ).score,
    ).toBe(100);
    expect(generate(options, generated.source, seeded(890)).source).not.toBe(generated.source);
  }
});

it('explains empty and incompatible selections', () => {
  expect(optionError({ ...DEFAULT_GENERATOR, groups: [] })).toBeTruthy();
  expect(optionError({ ...DEFAULT_GENERATOR, meter: '3/4', groups: ['long', 'sync'] })).toBeTruthy();
  expect(optionError({ ...DEFAULT_GENERATOR, meter: '6/8', groups: ['long'] })).toBeTruthy();
});

it('supports steady practice and does not promise to vary a single duration', () => {
  const options: GeneratorOptions = { ...DEFAULT_GENERATOR, groups: ['triplets'], rests: false };
  expect(canVary(options)).toBe(false);
  expect(generatedExercise(generate(options)).rhythm.measures.every((bar) => bar.length === 12)).toBe(true);
});

it('keeps the only triplet intact when there is another place for a rest', () => {
  const options: GeneratorOptions = { ...DEFAULT_GENERATOR, groups: ['beat', 'triplets'], rests: true };
  const last = generate(options, undefined, () => 0);
  const events = generatedExercise(last).rhythm.measures.flat();
  expect(events.filter((n) => n.triplet)).toHaveLength(3);
  expect(events.some((n) => n.rest)).toBe(true);
});
