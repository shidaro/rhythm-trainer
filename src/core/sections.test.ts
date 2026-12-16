import { expect, it } from 'vitest';
import { READING, getExercise } from '../content/reading';
import { fmtDuration, fmtMeasures } from '../lib/format';
import { noteOnsets, parseRhythm, secondsPerTick, totalTicks } from './rhythm';
import { scoreRhythm } from './scoring';
import { timingSections } from './sections';

it('keeps progress IDs unique and preserves the original 11 exercises', () => {
  expect(new Set(READING.map((ex) => ex.id)).size).toBe(READING.length);
  for (let n = 1; n <= 11; n++) expect(getExercise('r' + String(n).padStart(2, '0'))).toBeDefined();
});

it('reports the duration and four equal blocks of the longest pulse at different tempi', () => {
  const { rhythm, bpm } = getExercise('l06')!;
  expect(fmtMeasures(rhythm.measures.length)).toBe('128 тактов');
  expect(fmtDuration(totalTicks(rhythm) * secondsPerTick(rhythm, bpm))).toBe('5:07');
  expect(fmtDuration(totalTicks(rhythm) * secondsPerTick(rhythm, 80))).toBe('6:24');
  const notes = noteOnsets(rhythm, bpm, 0);
  const taps = notes.map((n, i) => n.time + 0.035 + (Math.floor(i / 128) - 1) * 0.02);
  const blocks = timingSections(rhythm, scoreRhythm(notes, taps, 35));
  expect(blocks.map((b) => b.count)).toEqual([128, 128, 128, 128]);
  expect(blocks.map((b) => Math.round(b.meanMs!))).toEqual([-20, 0, 20, 40]);
  expect(blocks.at(-1)).toMatchObject({ first: 97, last: 128 });
});

it('keeps early hits with their bar and excludes rests, missing and extra taps from means', () => {
  const rhythm = parseRhythm('2/4: q q | q qr | h | q q');
  const notes = noteOnsets(rhythm, 60, 0);
  const score = scoreRhythm(notes, [0.01, 1.03, 1.96, 3.2, 6], 0);
  const sections = timingSections(rhythm, score);
  expect(score.extraTaps).toBe(1);
  expect(sections[0].meanMs).toBeCloseTo(20);
  expect(sections[0].sdMs).toBeCloseTo(Math.sqrt(200));
  expect(sections[1]).toMatchObject({ total: 1, count: 1, meanMs: expect.closeTo(-40), sdMs: null });
  expect(sections[2]).toMatchObject({ total: 1, count: 0, meanMs: null, sdMs: null });
  expect(sections[3]).toMatchObject({ total: 2, count: 1, meanMs: 0 });
});
