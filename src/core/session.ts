import type { Exercise, Task } from '../content/exercise';
import { beatTicks, pulsesPerBar, secondsPerTick, totalTicks } from './rhythm';

import type { NoteResult } from './scoring';

type Pulse = Extract<Task, { mode: 'pulse' }>;

export function pulseBar(task: Pulse, bar: number) {
  return task.clicks[bar % task.clicks.length];
}

/** Plan count-ins, demonstration and answer on one clock, with no JS timer between them. */
export function planSession(
  exercise: Exercise,
  bpm: number,
  kind: 'play' | 'listen',
  fromTick: number,
  metronomeOn: boolean,
  notes: readonly { time: number }[],
) {
  const { rhythm, task } = exercise;
  const beatsPerBar = pulsesPerBar(rhythm.time);
  const fromBeat = fromTick / beatTicks(rhythm.time);
  const length = (totalTicks(rhythm) - fromTick) / beatTicks(rhythm.time);
  const period = 60 / bpm;
  const echo = kind === 'play' && task.mode === 'ear';
  const leadBeats = echo ? beatsPerBar * 2 + length : beatsPerBar;
  const start = fromTick * secondsPerTick(rhythm, bpm);
  const preview = echo || kind === 'listen'
    ? notes.map((n) => beatsPerBar * period + n.time - start).sort((a, b) => a - b)
    : undefined;
  const clickAt = (i: number) => {
    const counting = i < beatsPerBar || (echo && i >= leadBeats - beatsPerBar && i < leadBeats);
    if (counting) return i % beatsPerBar === 0 ? 'X' : 'x';
    if (task.mode === 'pulse') {
      const beat = fromBeat + i - leadBeats;
      return pulseBar(task, Math.floor(beat / beatsPerBar))[beat % beatsPerBar];
    }
    if (!metronomeOn) return '-';
    return i % beatsPerBar === 0 ? 'X' : 'x';
  };
  return {
    beatsPerBar,
    leadBeats,
    maxBeats: leadBeats + length,
    preview,
    audible: (i: number) => clickAt(i) !== '-',
    accent: (i: number) => clickAt(i) === 'X',
  };
}

/** Separate hits on guided beats from hits that rely on the player's own pulse. */
export function pulseAccuracy(
  task: Pulse,
  ticksPerBeat: number,
  events: readonly { startTick: number }[],
  notes: readonly NoteResult[],
) {
  const withClick = { hits: 0, total: 0 };
  const silent = { hits: 0, total: 0 };
  const beats = task.clicks[0].length;
  for (const note of notes) {
    const beat = Math.floor(events[note.index].startTick / ticksPerBeat);
    const clicks = pulseBar(task, Math.floor(beat / beats));
    const group = clicks[beat % beats] === '-' ? silent : withClick;
    group.total++;
    if (note.grade !== 'miss') group.hits++;
  }
  return { withClick, silent };
}
