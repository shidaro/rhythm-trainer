import { describe, expect, it } from 'vitest';
import { AudioEngine } from './engine';

describe('perfToAudio', () => {
  const convert = (state: AudioContextState, timestamp: AudioTimestamp, perfMs: number) => {
    const ctx = { state, currentTime: 9, outputLatency: 0.1, getOutputTimestamp: () => timestamp };
    return AudioEngine.prototype.perfToAudio.call({ ctx } as unknown as AudioEngine, perfMs);
  };

  it('uses the original event time even if the tap handler ran later', () => {
    expect(convert('running', { contextTime: 8.9, performanceTime: 2000 }, 1950)).toBeCloseTo(8.85);
  });

  it('does not extrapolate an old output timestamp while suspended', () => {
    expect(convert('suspended', { contextTime: 8.9, performanceTime: 2000 }, 8000)).toBe(9);
  });

  it('falls back to the output latency for a stale timestamp after resuming', () => {
    const now = performance.now();
    const corrected = convert('running', { contextTime: 8.9, performanceTime: now - 6000 }, now);
    expect(corrected).toBeLessThanOrEqual(8.9);
    expect(corrected).toBeGreaterThanOrEqual(8.9 - (performance.now() - now) / 1000);
  });
});
