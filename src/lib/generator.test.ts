import { afterEach, expect, it, vi } from 'vitest';
import { DEFAULT_GENERATOR, generate, generatedExercise } from '../core/generator';
import { loadGenerated, saveGenerated } from './generator';

afterEach(() => vi.unstubAllGlobals());

it('restores exactly the latest notation and keeps course records separate', () => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
  const first = generate(DEFAULT_GENERATOR);
  const last = generate({ ...DEFAULT_GENERATOR, bars: 32, bpm: 105 });
  saveGenerated(first);
  saveGenerated(last);
  expect(data.size).toBe(1);
  expect(data.has('rt.progress.v1')).toBe(false);
  expect(loadGenerated()).toEqual(last);
  expect(generatedExercise(loadGenerated()!)).toEqual(generatedExercise(last));
});

it('ignores malformed or incompatible local data', () => {
  const last = generate(DEFAULT_GENERATOR);
  for (const broken of [
    null,
    {},
    { ...last, source: '4/4: q' },
    { ...last, options: { ...last.options, meter: '5/4' } },
    { ...last, options: { ...last.options, groups: ['not-a-group'] } },
    { ...last, options: { ...last.options, bpm: 0 } },
  ]) {
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(broken) });
    expect(loadGenerated()).toBeNull();
  }
});
