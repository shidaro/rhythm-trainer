// Local physical string synthesis. Each partial is a damped resonator.
// The only recordings are the ten CC0 Virtuosity Drums hits in KIT.
import KIT from './kit.json';
import { LOOP_BEATS as beats, SAMPLE_RATE as SR } from './backing';
import type { Style } from './backing';

const tau = 2 * Math.PI;
// Am7, Fmaj7, Cadd9, G6

const chords = [
  [45, 52, 55, 60, 64],
  [41, 48, 53, 57, 60, 64],
  [48, 52, 55, 62, 64],
  [43, 50, 55, 59, 64],
];
const roots = [33, 29, 36, 31],
  leads = [28, 35, 30, 32];
const kit = KIT.map((code) => {
  const bytes = Uint8Array.from(atob(code), (c) => c.charCodeAt(0));
  return Float32Array.from(new Int16Array(bytes.buffer), (n) => n / 32768);
});
function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function stringSound(note: number, bass: boolean, variant: number) {
  const rand = random(442 + note * 34 + variant),
    f = 440 * 2 ** ((note - 69 + (rand() - 0.5) * (bass ? 0.032 : 0.099)) / 12);
  const x = new Float32Array(Math.ceil(SR * (bass ? 2.45 : 3.25)));
  const pos = bass ? 0.213 : 0.103 + 0.068 * rand();
  // Position of the pick, string stiffness and the acoustic body's resonances.
  const peak = (hz: number, c: number, w: number) => 1 / (1 + ((hz - c) / w) ** 2);
  const body = (hz: number) =>
    0.47 +
    0.87 * peak(hz, 107, 18) +
    0.78 * peak(hz, 202, 36) +
    0.58 * peak(hz, 384, 76) +
    0.37 * peak(hz, 693, 88) +
    0.36 * peak(hz, 2450, 720);
  for (let k = 1; k <= Math.min(bass ? 34 : 66, 10400 / f); k++) {
    const hz = k * f * Math.sqrt(1 + (bass ? 0.000064 : 0.000026) * (k * k - 1));
    const rate = (bass ? 1.55 : 0.93) + hz * (bass ? 0.0049 : 0.00145) + 0.00000032 * hz * hz;
    const damp = Math.exp(-rate / SR),
      omega = (tau * hz) / SR;
    const a = 2 * damp * Math.cos(omega),
      b = damp * damp;
    const amp = Math.sin(Math.PI * k * pos) * (bass ? 1 / k ** 1.33 : body(hz) / k ** 0.84);
    const phase = (rand() - 0.5) * 1.5 + Math.PI * 0.5;
    let y1 = amp * Math.sin(phase),
      y2 = (amp * Math.sin(phase - omega)) / damp;
    const end = Math.min(x.length, Math.floor((SR * 8) / rate));
    for (let i = 0; i < end; i++) {
      let y = a * y1 - b * y2;
      x[i] += y;
      y2 = y1;
      y1 = y;
    }
  }
  // Body thump and the short scrape as a pick releases the string.
  let lo = 0,
    hi = 0,
    sq = 0;
  for (let i = 0; i < x.length; i++) {
    let t = i / SR;
    if (t < 0.12) {
      lo += 0.59 * (rand() * 2 - 1 - lo);
      hi += 0.23 * (lo - hi);
      x[i] += (bass ? 0.23 : 1.7) * (lo - hi) * Math.exp(-t * 115);
      if (!bass) x[i] += (0.14 * Math.sin(t * tau * 101) + 0.09 * Math.sin(t * tau * 209)) * Math.exp(-t * 42);
    }
    x[i] *= Math.min(1, i / (bass ? 90 : 24)) * Math.min(1, (x.length - i) / 1200);
    if (bass) x[i] = Math.tanh(x[i] * 1.69);
    if (i < 4096) sq += x[i] ** 2;
  }
  const gain = (bass ? 0.158 : 0.084) / Math.sqrt(sq / 4096);
  for (let i = 0; i < x.length; i++) x[i] *= gain;
  return x;
}
interface Hit {
  track: 0 | 1 | 2;
  note: number;
  variant: number;
  at: number;
  velocity: number;
  length: number;
  pan: number;
}

function score(mode: number, bpm: number) {
  const events: Hit[] = [],
    rand = random(490);
  const sec = 60 / bpm;
  function put(
    track: Hit['track'],
    note: number,
    at: number,
    velocity: number,
    length: number,
    pan = 0,
    variant = 0,
  ) {
    if (at >= 0 && at < beats && length > 0) events.push({ track, note, at, velocity, length, pan, variant });
  }
  for (let bar = 0; bar < 8; bar++) {
    const c = bar % 4,
      notes = chords[c],
      root = roots[c],
      base = bar * 4;
    const strum = (t: number, dir: number, count: number, v: number, len: number, skip = 0) => {
      const lag = ((dir > 0 ? 0.017 : 0.011) * (0.76 + 0.57 * rand())) / sec;
      for (let j = 0; j < Math.min(count, notes.length - skip); j++) {
        let ix = dir > 0 ? j + skip : notes.length - 1 - j - skip;
        const variant = rand() > 0.5 ? 1 : 0;
        put(
          0,
          notes[ix],
          base + t + lag * j,
          v * (0.8 + 0.28 * rand()) * (ix === 0 ? 0.81 : 1),
          len - lag * j,
          (ix / notes.length - 0.5) * 0.43 - 0.12,
          variant,
        );
      }
    };
    if (mode === 0) {
      strum(0, 1, 6, 0.81, 1.05);
      strum(1, 1, 4, 0.59, 0.52, 1);
      strum(1.5, -1, 3, 0.64, 0.91);
      if (bar % 2 === 0) strum(2.25, -1, 2, 0.34, 0.19);
      strum(2.5, -1, 4, 0.78, 0.55);
      strum(3, 1, 5, 0.61, bar % 2 ? 0.28 : 0.49);
      if (bar !== 7) strum(3.5, -1, 3, 0.5, 0.5);
    } else if (mode === 1) {
      const last: Record<number, number> = {};
      const order = bar % 2 ? [0, 2, 3, 4, 2, 3, 1, 3] : [0, 2, 3, 1, 4, 3, 2, 1];
      for (let j = 7; j >= 0; j--) {
        const ix = order[j] === 4 ? notes.length - 1 : order[j];
        const at = j * 0.5 + rand() * 0.009;
        put(
          0,
          notes[ix],
          base + at,
          [1, 0.74, 0.92, 0.72, 1.12, 0.8, 0.82, 0.8][j],
          (last[ix] ?? 4) - at,
          (ix - 2) * 0.14,
          j % 2,
        );
        last[ix] = at;
      }
    } else {
      strum(0, 1, 4, 0.71, 0.22, 1);
      strum(0.75, -1, 3, 0.92, 0.21);
      strum(1.5, -1, 4, 0.88, 0.36);
      strum(2.25, 1, 4, 0.69, 0.19, 1);
      strum(2.75, -1, 3, 0.59, 0.19);
      strum(3.5, 1, 4, 0.94, 0.27, 1);
    }
    const line =
      mode === 1
        ? [
            [0, 0, 1.8],
            [2, 7, 0.8],
            [3, 12, 0.76],
          ]
        : mode === 2
          ? [
              [0, 0, 0.62],
              [0.75, 12, 0.19],
              [1.5, 7, 0.36],
              [2, 0, 0.43],
              [2.75, 12, 0.23],
              [3.25, 7, 0.23],
              [3.5, 0, 0.41],
            ]
          : [
              [0, 0, 1.32],
              [1.5, 7, 0.4],
              [2, 12, 0.53],
              [2.75, 7, 0.23],
              [3, 0, 0.44],
            ];
    if (mode === 0 || bar % 2) line.push([3.5, leads[c] - root, 0.415]);
    line.forEach(([t, delta, len], i) => {
      if (i && line[i - 1][0] === t) return;
      put(1, root + delta, base + t, i === 0 ? 1 : 0.79 + 0.11 * rand(), len);
    });
    const drum = (n: number, t: number, v: number, p = 0) => put(2, n, base + t, v, 6, p);
    for (let j = 0; j < 8; j++) {
      const jazz = mode === 1;
      if (jazz && j % 2 && bar % 2 === 0) continue;
      let open = j === 7 && bar % 2 === 1 && mode !== 1;
      drum(
        open ? 9 : j % 2 ? 7 + (bar % 2) : 6,
        j * 0.5,
        open ? 0.16 : (jazz ? 0.38 : 0.62) * (j % 2 ? 0.54 : 1) * (0.87 + rand() * 0.18),
        0.32,
      );
      if (mode === 2 && j % 3 === 0) drum(8, j * 0.5 + 0.25, 0.22, 0.32);
    }
    let kicks = [
      [0, 1.5, 2.75],
      [0, 2.5],
      [0, 0.75, 2, 2.75, 3.5],
    ][mode];
    if (mode === 0 && bar % 2) kicks = [0, 1.5, 2, 3.5];
    kicks.forEach((v, i) => drum(i % 2, v, (i ? 0.43 : 0.54) * (mode === 1 ? 0.79 : 1)));
    drum(mode === 1 ? 5 : 2, 1, 0.56, -0.07);
    drum(mode === 1 ? 5 : 3, 3, 0.595, -0.07);
    if (mode !== 1) {
      if (bar % 2) drum(4, 2.25, 0.126, -0.08);
      if (bar === 3 || bar === 7) {
        drum(4, 3.5, 0.23);
        drum(3, 3.75, 0.39);
      }
    }
  }
  return events.sort((a, b) => a.at - b.at);
}
const sounds = new Map<string, Float32Array>();
function sourceFor(e: Hit) {
  if (e.track === 2) return kit[e.note];
  const key = [e.track, e.note, e.variant].join('-');
  let sample = sounds.get(key);
  if (!sample) {
    sample = stringSound(e.note, e.track === 1, e.variant);
    sounds.set(key, sample);
  }
  return sample;
}
// Render only the selected progression. The timing comes from sample positions.
export function renderTrio(style: Style, bpm: number) {
  const mode = { strum: 0, picking: 1, funk: 2 }[style];
  const n = Math.round(((beats * 60) / bpm) * SR);
  const tracks = Array.from({ length: 3 }, () => [new Float32Array(n), new Float32Array(n)]);
  for (const e of score(mode, bpm)) {
    let [l, r] = tracks[e.track],
      sample = sourceFor(e);
    const start = Math.round(((e.at * 60) / bpm) * SR);
    const end = Math.min(sample.length, Math.round(((e.length * 60) / bpm) * SR));
    const a = e.velocity * Math.sqrt(1 - e.pan),
      b = e.velocity * Math.sqrt(1 + e.pan);
    const fade = Math.min(end * 0.42, e.track === 1 ? 1500 : 970);
    for (let i = 0; i < end; i++) {
      const index = (start + i) % n;
      const v = sample[i] * Math.min(1, (end - i) / fade);
      l[index] += v * a;
      r[index] += v * b;
    }
  }
  // Diffuse reflections. Delay lines wrap around at the loop boundary.
  for (const k of [0, 2]) {
    const [l, r] = tracks[k],
      dry = Float32Array.from(l, (x, i) => (x + r[i]) * 0.5);
    for (let side = 0; side < 2; side++) {
      const out = tracks[k][side];
      for (const ms of side ? [13.1, 29.3, 43.7, 63.9] : [17.9, 26.7, 39.1, 57.3]) {
        const d = Math.round((SR * ms) / 1000),
          g = (k === 0 ? 0.146 : 0.071) * (ms > 34 ? -0.6 : 1);
        let ring = new Float32Array(d),
          p = 0,
          lp = 0;
        for (let i = -Math.floor(SR * 0.46); i < n; i++) {
          const idx = i < 0 ? n + i : i;
          lp += 0.46 * (ring[p] - lp);
          ring[p] = dry[idx] + lp * 0.61;
          if (i >= 0) out[idx] += lp * g;
          if (++p === d) p = 0;
        }
      }
    }
  }
  // Mix the demo's three stems once, keeping the playback path small.
  const stereo = tracks[0];
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i < n; i++) {
      const sum = stereo[side][i] * 0.9 + tracks[1][side][i] * 0.76 + tracks[2][side][i] * 0.82;
      stereo[side][i] = Math.tanh(sum * 0.84);
    }
  }
  return stereo;
}
