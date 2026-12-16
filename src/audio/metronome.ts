// Look-ahead metronome ("a tale of two clocks"): a coarse JS timer wakes up
// every 25 ms and schedules clicks precisely on the audio clock.

import type { AudioEngine } from './engine';

export interface MetronomeOptions {
  bpm: number;
  beatsPerBar: number;
  /** Stop after this many beats (undefined = endless). */
  maxBeats?: number;
  /** Return false to keep a beat silent without changing the duration. */
  audible?: (index: number) => boolean;
  /** Extra time to receive latency-corrected taps after the last beat interval. */
  tailS?: number;
  /** Called when the full duration has been heard. */
  onEnd?: () => void;
}

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_S = 0.12;

export class Metronome {
  private timer: ReturnType<typeof setInterval> | null = null;
  private scheduled = new Set<AudioScheduledSourceNode>();
  private nextTime = 0;
  private index = 0;
  private readonly engine: AudioEngine;
  private readonly opts: MetronomeOptions;

  constructor(engine: AudioEngine, opts: MetronomeOptions) {
    this.engine = engine;
    this.opts = opts;
  }

  get running(): boolean {
    return this.timer !== null;
  }

  /** Returns the audio-clock time of the first beat, including the start delay. */
  start(delayS = 0.3): number {
    this.stop();
    const first = this.engine.ctx.currentTime + delayS;
    this.nextTime = first;
    this.index = 0;
    this.timer = setInterval(() => this.tick(), LOOKAHEAD_MS);
    this.tick();
    return first;
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    for (const node of this.scheduled) node.stop();
    this.scheduled.clear();
  }

  private tick(): void {
    const { ctx } = this.engine;
    const { bpm, beatsPerBar, maxBeats = Infinity, onEnd, tailS = 0 } = this.opts;
    const period = 60 / bpm;
    while (this.index < maxBeats && this.nextTime < ctx.currentTime + SCHEDULE_AHEAD_S) {
      if (this.opts.audible?.(this.index) ?? true) {
        for (const node of this.engine.beat(this.nextTime, this.index % beatsPerBar === 0)) {
          this.scheduled.add(node);
          node.onended = () => this.scheduled.delete(node);
        }
      }
      this.nextTime += period;
      this.index++;
    }
    if (this.index === maxBeats && this.engine.audibleNow() >= this.nextTime + tailS) {
      this.stop();
      onEnd?.();
    }
  }
}
