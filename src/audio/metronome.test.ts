import { afterEach, expect, it, vi } from 'vitest';
import type { AudioEngine } from './engine';
import type { MetronomeOptions } from './metronome';
import { Metronome } from './metronome';

function setup(bpm: number, tailS = 0, maxBeats = 4, preview?: number[], pattern?: Pick<MetronomeOptions, 'accent' | 'audible'>) {
  vi.useFakeTimers();
  let time = 0;
  const stop = vi.fn();
  const beat = vi.fn((_time: number, _accent: boolean) => [{ stop }]);
  const rhythmNote = vi.fn((_time: number) => [{ stop }]);
  const engine = {
    ctx: {
      get currentTime() {
        return time;
      },
    },
    audibleNow: () => time - 0.18,
    beat,
    rhythmNote,
  } as unknown as AudioEngine;
  const onEnd = vi.fn();
  const metro = new Metronome(engine, { bpm, beatsPerBar: 4, maxBeats, tailS, onEnd, preview, ...pattern });
  const advance = (to: number) => {
    time = to;
    vi.advanceTimersByTime(25);
  };
  return { metro, advance, onEnd, stop, beat, rhythmNote };
}

afterEach(() => vi.useRealTimers());

it.each([40, 80, 200])('finishes after the full audible bar at %i BPM', (bpm) => {
  const { metro, advance, onEnd, beat } = setup(bpm);
  metro.start(0.4);
  const end = 0.4 + 4 * (60 / bpm) + 0.18;
  for (let t = 0; t < end; t += 0.01) advance(t);
  expect(beat).toHaveBeenCalledTimes(4);
  expect(onEnd).not.toHaveBeenCalled();
  advance(end + 0.001);
  advance(end + 1);
  expect(onEnd).toHaveBeenCalledTimes(1);
});

it('cancels a click already scheduled in the look-ahead window', () => {
  const { metro, advance, stop, onEnd } = setup(80);
  metro.start(0.4);
  advance(0.31);
  metro.stop();
  expect(stop).toHaveBeenCalledOnce();
  advance(10);
  expect(onEnd).not.toHaveBeenCalled();
});

it('waits for the calibrated input delay before finalizing a fast exercise', () => {
  const { metro, advance, onEnd } = setup(200, 0.2);
  const first = metro.start(0.4);
  const end = first + 4 * 0.3 + 0.18;
  for (let t = 0; t < end; t += 0.025) advance(t);
  advance(end + 0.19);
  expect(onEnd).not.toHaveBeenCalled();
  advance(end + 0.21);
  expect(onEnd).toHaveBeenCalledOnce();
});

it('stays on the audio grid for 256 bars despite irregular scheduler wakeups', () => {
  const count = 256 * 4;
  const bpm = 137;
  const { metro, advance, beat, onEnd } = setup(bpm, 0, count);
  const first = metro.start(0.4);
  const end = first + count * (60 / bpm) + 0.18;
  // Simulate uneven JS wakeups, all within the 120 ms look-ahead budget.
  let now = 0;
  let step = 0;
  while (now < end) {
    advance(now);
    now += [0.025, 0.065, 0.03, 0.095][step++ % 4];
  }
  expect(beat).toHaveBeenCalledTimes(count);
  expect(onEnd).not.toHaveBeenCalled();
  advance(now);
  expect(onEnd).toHaveBeenCalledOnce();
  const drift = beat.mock.calls.map(([time], i) => Math.abs(time - (first + i * (60 / bpm))));
  expect(Math.max(...drift)).toBeLessThan(0.000001);
  expect(beat.mock.calls.every(([, accent], i) => accent === (i % 4 === 0))).toBe(true);
});

it('schedules preview notes just ahead of playback and cancels them on stop', () => {
  const { metro, advance, rhythmNote, stop } = setup(80, 0, 516, [3, 3.375, 3.75, 384]);
  const first = metro.start(0.4);
  expect(rhythmNote).not.toHaveBeenCalled();
  for (let t = 0; t < first + 3; t += 0.025) advance(t);
  expect(rhythmNote.mock.calls).toEqual([[first + 3]]);
  advance(first + 3.3);
  expect(rhythmNote.mock.calls[1]).toEqual([first + 3.375]);
  metro.stop();
  expect(stop).toHaveBeenCalledTimes(7);
  advance(first + 384);
  expect(rhythmNote).toHaveBeenCalledTimes(2);
});

it('keeps silent beats on the clock and applies custom accents', () => {
  const { metro, advance, beat } = setup(60, 0, 4, undefined, {
    audible: (i) => i !== 2,
    accent: (i) => i === 1,
  });
  const start = metro.start(0.4);
  for (let t = 0; t < 5; t += 0.025) advance(t);
  expect(beat.mock.calls).toEqual([[start, false], [start + 1, true], [start + 3, false]]);
});
