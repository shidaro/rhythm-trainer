import { parseRhythm } from '../core/rhythm';
import type { Rhythm } from '../core/rhythm';

export interface Exercise {
  id: string;
  title: string;
  hint: string;
  bpm: number;
  rhythm: Rhythm;
  task: Task;
}

export type Task =
  | { mode: 'reading' }
  | { mode: 'ear' }
  // One string per bar of a repeating click pattern. X = accent, x = click, - = silence.
  | { mode: 'pulse'; clicks: string[] };

export interface Section {
  title: string;
  exercises: Exercise[];
}

export function exercise(id: string, title: string, hint: string, bpm: number, src: string, task: Task = { mode: 'reading' }): Exercise {
  return { id, title, hint, bpm, rhythm: parseRhythm(src), task };
}
