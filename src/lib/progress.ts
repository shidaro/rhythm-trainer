import { load, save } from './storage';

export interface Best {
  score: number;
  stars: number;
  bpm?: number; // Absent for results saved before tempo tracking.
}

const KEY = 'rt.progress.v1';

export function loadProgress(): Record<string, Best> {
  const all = load<Record<string, Best>>(KEY, {});
  return Object.fromEntries(Object.entries(all).filter(([, best]) => best.score > 0));
}

/** Stores the result if it beats the previous best. Returns true when it is a new record. */
export function recordResult(id: string, score: number, stars: number, bpm: number): boolean {
  if (score <= 0) return false;
  const all = loadProgress();
  const prev = all[id];
  if (prev && (prev.score > score || (prev.score === score && (prev.bpm ?? 0) >= bpm))) return false;
  all[id] = { score, stars, bpm };
  save(KEY, all);
  return true;
}
