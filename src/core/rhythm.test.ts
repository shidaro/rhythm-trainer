import { describe, expect, it } from 'vitest';
import { READING } from '../content/reading';
import { flatten, measureTicks, noteOnsets, parseRhythm, secondsPerTick, totalTicks } from './rhythm';
import { inputStart, matchWindowMs, rewindScore, scoreRhythm } from './scoring';

describe('parseRhythm', () => {
  it('parses notes, rests and dots', () => {
    const r = parseRhythm('4/4: q. 8 qr q | h h');
    expect(r.time).toEqual({ beats: 4, unit: 4 });
    expect(r.measures).toHaveLength(2);
    expect(r.measures[0][0]).toEqual({ value: 'q', dotted: true, rest: false });
    expect(r.measures[0][2]).toEqual({ value: 'q', dotted: false, rest: true });
    expect(totalTicks(r)).toBe(96);
  });

  it('rejects measures with the wrong length', () => {
    expect(() => parseRhythm('4/4: q q q')).toThrow(/Такт 1/);
    expect(() => parseRhythm('3/4: q q q | h h')).toThrow(/Такт 2/);
    expect(() => parseRhythm('q q q q')).toThrow(/размера/);
    expect(() => parseRhythm('4/4: q q x q')).toThrow(/"x"/);
  });

  it('supports eighth-note meters', () => {
    const r = parseRhythm('6/8: q 8 q 8');
    expect(totalTicks(r)).toBe(36);
  });
});

describe('noteOnsets', () => {
  it('skips rests and converts ticks to seconds', () => {
    const r = parseRhythm('4/4: q 8 8 qr q');
    const on = noteOnsets(r, 120, 10);
    expect(on.map((o) => o.index)).toEqual([0, 1, 2, 4]);
    expect(on.map((o) => o.time)).toEqual([10, 10.5, 10.75, 11.5]);
    expect(flatten(r)[3].event.rest).toBe(true);
  });
});

describe('scoreRhythm', () => {
  const expected = noteOnsets(parseRhythm('4/4: q q q q'), 60, 0);

  it('gives full marks for exact taps', () => {
    const r = scoreRhythm(expected, [0, 1, 2, 3], 0);
    expect(r.score).toBe(100);
    expect(r.stars).toBe(3);
    expect(r.extraTaps).toBe(0);
  });

  it('applies the latency offset', () => {
    const r = scoreRhythm(expected, [0.05, 1.05, 2.05, 3.05], 50);
    expect(r.notes.every((n) => n.grade === 'perfect')).toBe(true);
  });

  it('marks missed notes and penalises extra taps', () => {
    const r = scoreRhythm(expected, [0, 0.5, 2.04, 3.2], 0);
    expect(r.notes.map((n) => n.grade)).toEqual(['perfect', 'miss', 'good', 'miss']);
    expect(r.notes[1].deviationMs).toBeNull();
    expect(r.extraTaps).toBe(2);
    expect(r.taps.map((t) => t.grade)).toEqual(['perfect', 'extra', 'good', 'extra']);
    expect(r.score).toBe(Math.round(((1 + 0.6 - 2 * 0.5) / 4) * 100));
  });

  it('does not let one tap count for two notes', () => {
    const fast = noteOnsets(parseRhythm('4/4: 16 16 16 16 h.'), 60, 0);
    const r = scoreRhythm(fast, [0.125], 0);
    expect(r.notes.filter((n) => n.deviationMs !== null)).toHaveLength(1);
  });
});

describe('live scoring and pause', () => {
  const notes = noteOnsets(parseRhythm('4/4: q q q q | q q q q'), 80, 0);
  const perfect = notes.map((n) => n.time);

  it('updates both dots when the second tap is closer', () => {
    const score = scoreRhythm(notes, [0.65, 0.75], 0);
    expect(score.taps.map((tap) => tap.grade)).toEqual(['extra', 'perfect']);
    expect(score.notes[1].deviationMs).toBe(0);
    expect(score.extraTaps).toBe(1);
  });

  it('removes early and duplicate hits on a replayed downbeat', () => {
    const score = scoreRhythm(notes, [...perfect.slice(0, 4), 2.91, 2.97, 3.2], 0);
    const kept = rewindScore(notes, score, 3);
    const replay = scoreRhythm(notes, [...kept.taps.map((tap) => tap.time), ...perfect.slice(4)], 0);
    expect(replay.score).toBe(100);
    expect(replay.extraTaps).toBe(0);
    expect(rewindScore(notes, replay, 0).taps).toEqual([]);
  });

  it('keeps a late eighth from the preceding bar at high tempo', () => {
    const fast = noteOnsets(parseRhythm('4/4: h. 8 8 | q q q q'), 200, 0);
    const score = scoreRhythm(fast, [1.11, 1.15], 0);
    const kept = rewindScore(fast, score, 1.2);
    expect(kept.taps).toEqual([{ time: 1.11, grade: 'good', note: 2 }]);
    expect(matchWindowMs(fast.map((n) => n.time))).toBeCloseTo(75);
  });

  it('ignores the count-in up to the early edge, with no grace before a rest', () => {
    expect(inputStart(notes, 3, 0.15)).toBeCloseTo(2.85);
    expect(inputStart(notes.slice(1), 0, 0.15)).toBe(0);
  });
});

it('keeps inclusive grading boundaries despite floating point drift', () => {
  const notes = [{ time: 3, index: 0 }, { time: 4, index: 1 }];
  const r = scoreRhythm(notes, [3.025, 3.94], 0);
  expect(r.taps.map((t) => t.grade)).toEqual(['perfect', 'good']);
});

it.each([40, 80, 200])('preserves correct taps across every exercise and bar at %i BPM', (bpm) => {
  for (const { rhythm } of READING) {
    const notes = noteOnsets(rhythm, bpm, 0);
    const taps = notes.map((n) => n.time + 0.02);
    const score = scoreRhythm(notes, taps.map((t) => t + 0.09), 90);
    expect(score.score).toBe(100);
    rhythm.measures.forEach((_, i) => {
      const start = i * measureTicks(rhythm.time) * secondsPerTick(rhythm, bpm);
      const kept = rewindScore(notes, score, start);
      const replay = [...kept.taps.map((tap) => tap.time), ...taps.filter((t) => t >= start)];
      expect(scoreRhythm(notes, replay, 0).score).toBe(100);
    });
  }
});

it('scores a long sequence with rests and a pause near the end', () => {
  const rhythm = parseRhythm('4/4: ' + Array(128).fill('q 8 8 qr q').join(' | '));
  const bpm = 137;
  const notes = noteOnsets(rhythm, bpm, 0);
  const times = notes.map((n) => n.time);
  const start = 119 * measureTicks(rhythm.time) * secondsPerTick(rhythm, bpm);
  const interrupted = scoreRhythm(notes, [...times.filter((t) => t < start), start - 0.09], 0);
  const kept = rewindScore(notes, interrupted, start);
  const replay = [...kept.taps.map((t) => t.time), ...times.filter((t) => t >= start)];
  const result = scoreRhythm(notes, replay, 0);
  expect(result.notes).toHaveLength(512);
  expect(result.extraTaps).toBe(0);
  expect(result.score).toBe(100);
});
