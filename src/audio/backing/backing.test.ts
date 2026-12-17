import { expect, it, vi } from 'vitest';
import { COURSES } from '../../content/catalog';
import { DEFAULT_SOUNDS } from '../engine';
import { LOOP_BEATS, SAMPLE_RATE, playBacking, supportsBacking } from './backing';
import { renderTrio } from './render';

it('leaves accompaniment off by default and offers it only for 4/4 sight-reading', () => {
  expect(DEFAULT_SOUNDS.music).toBe('off');
  for (const [mode, { sections }] of Object.entries(COURSES)) {
    for (const ex of sections.flatMap((s) => s.exercises)) {
      const { beats, unit } = ex.rhythm.time;
      expect(supportsBacking(ex)).toBe(mode === 'reading' && beats === 4 && unit === 4);
    }
  }
});

it.each([['strum', 40], ['picking', 95], ['funk', 200]] as const)(
  'renders eight full bars of %s at %i BPM with bounded stereo output', (style, bpm) => {
    const channels = renderTrio(style, bpm);
    expect(channels).toHaveLength(2);
    for (const samples of channels) {
      expect(samples.length).toBe(Math.round(SAMPLE_RATE * 32 * 60 / bpm));
      let peak = 0;
      for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
      expect(peak).toBeLessThanOrEqual(1);
      expect(peak).toBeGreaterThan(0.1);
    }
  },
);

it.each([40, 95, 137, 200])('aligns the loop and the resumed bar to the metronome at %i BPM', (bpm) => {
  const period = 60 / bpm;
  const duration = Math.round(SAMPLE_RATE * LOOP_BEATS * period) / SAMPLE_RATE;
  const source = { start: vi.fn(), stop: vi.fn(), connect: vi.fn(), loop: false, playbackRate: { value: 1 } };
  const gain = {
    setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn(),
  };
  const ctx = {
    currentTime: 3, createBufferSource: () => source, createGain: () => ({ connect: vi.fn(), gain }),
  } as unknown as AudioContext;
  const start = 3.4 + period * 4;
  const cancel = playBacking(ctx, {} as AudioNode, { duration } as AudioBuffer, bpm, start, 36, 512 - 36);
  expect(source.loop).toBe(true);
  expect(source.start).toHaveBeenCalledWith(start, duration / 8);
  expect(source.stop).toHaveBeenCalledWith(start + 476 * period);
  expect(16 * duration / source.playbackRate.value).toBeCloseTo(512 * period, 9);
  // A stop during the count-in must also cancel the pending source.
  cancel();
  expect(source.stop).toHaveBeenLastCalledWith(3.025);
});
