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
  /** Override the normal first-beat accent. */
  accent?: (index: number) => boolean;
  /** Sorted demonstration notes in seconds from the first count-in click. */
  preview?: readonly number[];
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
  private first = 0;
  private previewIndex = 0;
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
    this.first = this.engine.ctx.currentTime + delayS;
    this.previewIndex = 0;
    this.index = 0;
    this.timer = setInterval(() => this.tick(), LOOKAHEAD_MS);
    this.tick();
    return this.first;
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    for (const node of this.scheduled) node.stop();
    this.scheduled.clear();
  }

  private track(nodes: AudioScheduledSourceNode[]) {
    for (const node of nodes) {
      this.scheduled.add(node);
      node.onended = () => this.scheduled.delete(node);
    }
  }

  private tick(): void {
    const { bpm, beatsPerBar, maxBeats = Infinity, onEnd, tailS = 0, preview } = this.opts;
    const period = 60 / bpm;
    const horizon = this.engine.ctx.currentTime + SCHEDULE_AHEAD_S;
    while (this.index < maxBeats && this.first + this.index * period < horizon) {
      if (this.opts.audible?.(this.index) ?? true) {
        const accent = this.opts.accent?.(this.index) ?? this.index % beatsPerBar === 0;
        this.track(this.engine.beat(this.first + this.index * period, accent));
      }
      this.index++;
    }
    // A long preview only needs the nodes that are about to sound.
    if (preview) {
      while (this.previewIndex < preview.length && this.first + preview[this.previewIndex] < horizon) {
        this.track(this.engine.rhythmNote(this.first + preview[this.previewIndex++]));
      }
    }
    if (this.index === maxBeats && this.engine.audibleNow() >= this.first + maxBeats * period + tailS) {
      this.stop();
      onEnd?.();
    }
  }
}
