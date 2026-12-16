// Scoring a played rhythm: one-to-one matching of taps to expected onsets.

import { EPSILON_MS, grade, nearestIndex } from './timing';
import type { Grade } from './timing';

export interface NoteResult {
  /** Index of the event in the flattened rhythm. */
  index: number;
  expected: number;
  /** Signed deviation in ms, or null if the note was not played. */
  deviationMs: number | null;
  grade: Grade;
}

/** How a single tap was judged: its note's grade, or 'extra' if it matched no note. */
export type TapGrade = Grade | 'extra';

export interface TapResult {
  /** Latency-corrected tap time (seconds, audio clock). */
  time: number;
  grade: TapGrade;
  /** Position in `expected` of the note this tap was matched to. */
  note?: number;
}

export interface ScoreResult {
  notes: NoteResult[];
  /** One entry per tap, in input order. */
  taps: TapResult[];
  extraTaps: number;
  /** 0..100 */
  score: number;
  stars: 0 | 1 | 2 | 3;
  meanMs: number;
}

const POINTS: Record<Grade, number> = { perfect: 1, good: 0.6, miss: 0 };
const EXTRA_PENALTY = 0.5;

/** Matching window: generous enough for beginners, but never overlapping the neighbour note. */
export function matchWindowMs(onsets: readonly number[]): number {
  let minGap = Infinity;
  for (let i = 1; i < onsets.length; i++) minGap = Math.min(minGap, onsets[i] - onsets[i - 1]);
  const half = Number.isFinite(minGap) ? (minGap * 1000) / 2 : Infinity;
  return Math.min(150, half);
}

/**
 * @param expected sounding notes with their onset times (seconds, audio clock)
 * @param taps tap times (seconds, audio clock, NOT latency-corrected)
 * @param offsetMs calibrated latency to subtract from taps
 */
export function scoreRhythm(
  expected: readonly { index: number; time: number }[],
  taps: readonly number[],
  offsetMs: number,
): ScoreResult {
  const corrected = taps.map((t) => t - offsetMs / 1000);
  const times = expected.map((e) => e.time);
  const windowMs = matchWindowMs(times);

  // All candidate pairs within the window, closest first; assign greedily one-to-one.
  const pairs: { e: number; t: number; dev: number }[] = [];
  corrected.forEach((tap, t) => {
    // Windows touch only at the midpoint. Check both neighbours for exact ties.
    const nearest = nearestIndex(tap, times);
    for (let e = Math.max(0, nearest - 1); e <= Math.min(times.length - 1, nearest + 1); e++) {
      const dev = (tap - times[e]) * 1000;
      if (Math.abs(dev) <= windowMs + EPSILON_MS) pairs.push({ e, t, dev });
    }
  });
  pairs.sort((a, b) => Math.abs(a.dev) - Math.abs(b.dev) || a.e - b.e || a.t - b.t);

  const devByNote = new Map<number, number>();
  const matchByTap = new Map<number, { note: number; dev: number }>();
  for (const p of pairs) {
    if (devByNote.has(p.e) || matchByTap.has(p.t)) continue;
    devByNote.set(p.e, p.dev);
    matchByTap.set(p.t, { note: p.e, dev: p.dev });
  }

  const notes: NoteResult[] = expected.map((ex, e) => {
    const dev = devByNote.get(e);
    return {
      index: ex.index,
      expected: ex.time,
      deviationMs: dev ?? null,
      grade: dev === undefined ? 'miss' : grade(dev),
    };
  });

  const tapResults: TapResult[] = corrected.map((time, t) => {
    const match = matchByTap.get(t);
    if (!match) return { time, grade: 'extra' };
    return { time, grade: grade(match.dev), note: match.note };
  });

  const extraTaps = taps.length - matchByTap.size;
  const points = notes.reduce((s, n) => s + POINTS[n.grade], 0) - extraTaps * EXTRA_PENALTY;
  const score = expected.length ? Math.max(0, Math.round((points / expected.length) * 100)) : 0;
  const stars = score >= 90 ? 3 : score >= 75 ? 2 : score >= 50 ? 1 : 0;
  const played = [...devByNote.values()];
  const meanMs = played.length ? played.reduce((s, d) => s + d, 0) / played.length : 0;

  return { notes, taps: tapResults, extraTaps, score, stars, meanMs };
}

/** Start accepting taps at the first note's early edge, or the barline for a rest. */
export function inputStart(onsets: readonly { time: number }[], start: number, windowS: number): number {
  return onsets.some((o) => o.time === start) ? start - windowS : start;
}

/** Drop the replayed bar, including early hits and doubles, while keeping late hits of the previous bar. */
export function rewindScore(
  onsets: readonly { index: number; time: number }[],
  score: ScoreResult,
  start: number,
): ScoreResult {
  const windowS = matchWindowMs(onsets.map((o) => o.time)) / 1000;
  const cut = inputStart(onsets, start, windowS);
  const kept = score.taps.filter((t) =>
    t.note === undefined ? t.time < cut - EPSILON_MS / 1000 : onsets[t.note].time < start,
  );
  return scoreRhythm(onsets, kept.map((t) => t.time), 0);
}
