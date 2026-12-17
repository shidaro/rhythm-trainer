import { expect, it } from 'vitest';
import { COURSES } from '../content/catalog';
import { beatTicks, flatten, measureTicks, noteOnsets, parseRhythm, pulsesPerBar, secondsPerTick } from './rhythm';
import { scoreRhythm } from './scoring';
import { planSession, pulseAccuracy } from './session';

const all = Object.values(COURSES).flatMap(({ sections }) => sections.flatMap((s) => s.exercises));
const lesson = (id: string) => all.find((ex) => ex.id === id)!;

it('uses unique progress keys and complete click patterns across the catalog', () => {
  expect(new Set(all.map((ex) => ex.id)).size).toBe(all.length);
  for (const { task, rhythm, bpm } of all) {
    if (task.mode === 'pulse') {
      expect(task.clicks.length).toBeGreaterThan(0);
      for (const bar of task.clicks) {
        expect(bar).toHaveLength(pulsesPerBar(rhythm.time));
        expect(bar).toMatch(/^[Xx-]+$/);
      }
    }
    const notes = noteOnsets(rhythm, bpm, 0);
    expect(scoreRhythm(notes, notes.map((n) => n.time), 0).score).toBe(100);
  }
});

it('fits a triplet exactly into one beat', () => {
  const rhythm = parseRhythm('2/4: tri q');
  expect(noteOnsets(rhythm, 60, 0).map((n) => n.time)).toEqual([0, 1 / 3, 2 / 3, 1]);
});

it.each([[6, 2], [9, 3], [12, 4]])('uses dotted quarters for %i/8', (n, beats) => {
  const rhythm = parseRhythm(n + '/8: ' + '8 '.repeat(n));
  expect(pulsesPerBar(rhythm.time)).toBe(beats);
  expect(secondsPerTick(rhythm, 60) * measureTicks(rhythm.time)).toBe(beats);
  expect(noteOnsets(rhythm, 60, 0)[3].time).toBe(1);
});

it.each([['e01', 4, 4], ['e06', 3, 6], ['e12', 4, 16]] as const)(
  'plays %s once between two count-ins, then leaves the full response silent',
  (id, beats, length) => {
    const ex = lesson(id);
    const notes = noteOnsets(ex.rhythm, 60, 0);
    const plan = planSession(ex, 60, 'play', 0, false, notes);
    expect(plan.leadBeats).toBe(2 * beats + length);
    expect(plan.maxBeats).toBe(plan.leadBeats + length);
    expect(plan.preview).toEqual(notes.map((n) => beats + n.time));
    for (let i = 0; i < plan.maxBeats; i++) {
      expect(plan.audible(i)).toBe(i < beats || (i >= beats + length && i < plan.leadBeats));
    }
    const replay = planSession(ex, 60, 'listen', 0, true, notes);
    expect(replay.leadBeats).toBe(beats);
    expect(replay.maxBeats).toBe(beats + length);
  },
);

it('restores clicks after a silent bar and separates the two groups of hits', () => {
  const ex = lesson('p04');
  const { task, rhythm } = ex;
  if (task.mode !== 'pulse') throw Error('Expected pulse task');
  const notes = noteOnsets(rhythm, 60, 0);
  const plan = planSession(ex, 60, 'play', 0, false, notes);
  expect(plan.preview).toBeUndefined();
  expect([0, 4, 8, 11, 12, 36].map(plan.audible)).toEqual([true, true, false, false, true, true]);
  const resumed = planSession(ex, 60, 'play', measureTicks(rhythm.time), false, notes);
  expect([0, 3, 4, 7, 8].map(resumed.audible)).toEqual([true, true, false, false, true]);
  const score = scoreRhythm(notes, [0, 1, 4], 0);
  expect(pulseAccuracy(task, beatTicks(rhythm.time), flatten(rhythm), score.notes)).toEqual({
    withClick: { hits: 2, total: 20 }, silent: { hits: 1, total: 16 },
  });
});

it('keeps the shifted accents after resuming from the second measure', () => {
  const ex = lesson('p11');
  const plan = planSession(ex, 80, 'play', measureTicks(ex.rhythm.time), true, []);
  expect([0, 4, 5, 10, 15, 16].map(plan.accent)).toEqual([true, false, true, true, true, true]);
});
