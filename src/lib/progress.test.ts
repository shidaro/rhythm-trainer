import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadProgress, recordResult } from './progress';

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

it('never shows a zero as a record and reads old results without tempo', () => {
  localStorage.setItem('rt.progress.v1', JSON.stringify({ r01: { score: 0, stars: 0 }, r02: { score: 75, stars: 2 } }));
  expect(recordResult('r03', 0, 0, 80)).toBe(false);
  expect(loadProgress()).toEqual({ r02: { score: 75, stars: 2 } });
});

it('breaks ties by tempo, without lowering the best score', () => {
  expect(recordResult('r01', 100, 3, 80)).toBe(true);
  expect(recordResult('r01', 100, 3, 75)).toBe(false);
  expect(recordResult('r01', 100, 3, 90)).toBe(true);
  expect(recordResult('r01', 95, 3, 100)).toBe(false);
  expect(loadProgress().r01).toEqual({ score: 100, stars: 3, bpm: 90 });
});
