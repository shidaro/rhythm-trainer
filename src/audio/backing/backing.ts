import type { Exercise } from '../../content/exercise';

export const LOOP_BEATS = 32;
export const SAMPLE_RATE = 32000;
export const STYLES = { off: 'Выкл.', strum: 'Бой', picking: 'Перебор', funk: 'Фанк' };
export type Style = Exclude<keyof typeof STYLES, 'off'>;

export function supportsBacking({ task, rhythm }: Exercise) {
  return task.mode === 'reading' && rhythm.time.beats === 4 && rhythm.time.unit === 4;
}

/** One source for the whole exercise. Compensate for rounding the loop to whole samples. */
export function playBacking(
  ctx: AudioContext,
  output: AudioNode,
  buffer: AudioBuffer,
  bpm: number,
  start: number,
  fromBeat: number,
  beats: number,
) {
  const period = 60 / bpm;
  const end = start + beats * period;
  const source = ctx.createBufferSource();
  const envelope = ctx.createGain();
  source.buffer = buffer;
  source.loop = true;
  source.playbackRate.value = buffer.duration / (LOOP_BEATS * period);
  source.connect(envelope);
  envelope.connect(output);
  envelope.gain.setValueAtTime(1, end - 0.045);
  envelope.gain.linearRampToValueAtTime(0, end);
  source.start(start, ((fromBeat % LOOP_BEATS) * buffer.duration) / LOOP_BEATS);
  source.stop(end);
  return () => {
    const now = ctx.currentTime;
    if (now >= end) return;
    envelope.gain.cancelScheduledValues(now);
    envelope.gain.setTargetAtTime(0, now, 0.004);
    source.stop(Math.min(end, now + 0.025));
  };
}
