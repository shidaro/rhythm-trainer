import { afterEach, expect, it, vi } from 'vitest';
import type { AudioEngine } from './engine';
import { Metronome } from './metronome';

function setup(bpm: number, tailS = 0) {
  vi.useFakeTimers();
  let time = 0;
  const stop = vi.fn();
  const beat = vi.fn(() => [{ stop }]);
  const engine = {
    ctx: {
      get currentTime() {
        return time;
      },
    },
    audibleNow: () => time - 0.18,
    beat,
  } as unknown as AudioEngine;
  const onEnd = vi.fn();
  const metro = new Metronome(engine, { bpm, beatsPerBar: 4, maxBeats: 4, tailS, onEnd });
  const advance = (to: number) => {
    time = to;
    vi.advanceTimersByTime(25);
  };
  return { metro, advance, onEnd, stop, beat };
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
