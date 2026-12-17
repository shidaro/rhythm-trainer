import { useEffect, useState } from 'react';
import { SAMPLE_RATE } from './backing';
import type { Style } from './backing';

interface Rendered {
  key: string;
  buffer: AudioBuffer | null;
}

/** Never synthesize on the UI thread, or reuse a loop at a different tempo. */
export function useBacking(ctx: AudioContext, style: Style | 'off', bpm: number) {
  const [last, setLast] = useState<Rendered | null>(null);
  const key = style + '/' + bpm;
  const active = style !== 'off';
  const ready = active && last?.key === key;

  useEffect(() => {
    if (!active || ready) return;
    let worker: Worker | undefined;
    const finish = (buffer: AudioBuffer | null) => {
      clearTimeout(timeout);
      worker?.terminate();
      setLast({ key, buffer });
    };
    const timeout = setTimeout(() => finish(null), 12000);
    // Allow several tempo button presses without starting a render for each.
    const timer = setTimeout(() => {
      try {
        worker = new Worker(new URL('./trio.worker.ts', import.meta.url), { type: 'module' });
        worker.onerror = () => finish(null);
        worker.onmessage = ({ data }: MessageEvent<Float32Array<ArrayBuffer>[]>) => {
          try {
            const buffer = ctx.createBuffer(2, data[0].length, SAMPLE_RATE);
            data.forEach((samples, i) => buffer.copyToChannel(samples, i));
            finish(buffer);
          } catch {
            finish(null);
          }
        };
        worker.postMessage({ style, bpm });
      } catch {
        finish(null);
      }
    }, 140);
    return () => {
      clearTimeout(timer);
      clearTimeout(timeout);
      worker?.terminate();
    };
  }, [ctx, active, key, ready, style, bpm]);

  return {
    loading: active && !ready,
    failed: ready && !last.buffer,
    retry: () => setLast(null),
    buffer: ready ? last.buffer : null,
  };
}
