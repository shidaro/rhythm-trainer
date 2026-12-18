import { useEffect, useMemo, useRef, useState } from 'react';
import { Beam, BarlineType, Dot, Formatter, Fraction, Renderer, Stave, StaveNote, Tuplet, Voice } from 'vexflow/bravura';
import { PPQ, beatTicks, flatten, measureTicks } from '../core/rhythm';
import type { Rhythm, RhythmEvent } from '../core/rhythm';
import type { TapGrade } from '../core/scoring';
import { tickToPoint } from './notationGeometry';
import type { MeasureGeometry } from './notationGeometry';

/** A tap to show on the notation, positioned by its time in ticks from the rhythm start. */
export interface TapDot {
  tick: number;
  grade: TapGrade;
  /** Start tick of the matched note: keeps the dot in that note's row. */
  noteTick?: number;
}

interface Props {
  rhythm: Rhythm;
  /** Index (in the flattened rhythm) of the event being played now. */
  current?: number;
  /** Keep the requested bar visible when playback is inactive. */
  focusMeasure?: number;
  /** Taps to draw where they happened. */
  taps?: readonly TapDot[];
  /** Flattened indices of notes that were not played: shown as hollow circles. */
  missed?: ReadonlySet<number>;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const DOT_R = 4.5;
/** Logical height of one measure row (staff + tap dots underneath). */
const ROW_H = 84;
/** VexFlow reserves room above the staff that a single-line rhythm staff does not need. */
const STAVE_TOP_TRIM = 18;
/** Room on the left for the measure number. */
const NUM_W = 26;

let fontsReady: Promise<unknown> | null = null;
function loadFonts() {
  fontsReady ??= document.fonts.load('30px Bravura').catch(() => undefined);
  return fontsReady;
}

function vfDuration(e: RhythmEvent): string {
  // 'd' sets the dotted tick count; the dot glyph itself is attached separately.
  return e.value + (e.dotted ? 'd' : '') + (e.rest ? 'r' : '');
}

/** Beaming groups: per beat in simple meters, per dotted quarter in compound ones. */
function beamGroups(r: Rhythm): Fraction[] {
  const { beats, unit } = r.time;
  if (unit === 8 && beats % 3 === 0) return [new Fraction(3, 8)];
  return [new Fraction(beatTicks(r.time) / PPQ, 4)];
}

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/** One measure per row, numbered on the left. Returns tap-positioning geometry and the row height in px. */
function drawRhythm(
  host: HTMLDivElement,
  rhythm: Rhythm,
  width: number,
) {
  // Draw in a smaller logical space and scale up: bigger, easier-to-read notes on phones.
  // Dense generated measures may have up to 20 sixteenths on one row.
  const longest = Math.max(...rhythm.measures.map((bar) => bar.length));
  const baseScale = width < 420 ? 1.15 : 1.35;
  const scale = longest > 12 ? Math.min(baseScale, width / (NUM_W + 16 + longest * 19)) : baseScale;
  const logical = width / scale;
  const rows = rhythm.measures.length;
  const extra = rhythm.measures.some((bar) => bar.some((e) => e.triplet)) ? 23 : 0;
  const rowHeight = ROW_H + extra;
  const renderer = new Renderer(host, Renderer.Backends.SVG);
  renderer.resize(width, Math.ceil(rows * rowHeight * scale));
  const ctx = renderer.getContext();
  ctx.scale(scale, scale);
  const svg = host.querySelector('svg')!;

  const flat = flatten(rhythm);
  const perMeasure = measureTicks(rhythm.time);
  const geoms: MeasureGeometry[] = [];
  const backgrounds: SVGElement[] = [];
  const glyphs: (SVGElement | undefined)[] = [];
  const misses = new Map<number, SVGCircleElement>();
  let flatIndex = 0;

  rhythm.measures.forEach((events, m) => {
    const y0 = m * rowHeight;
    backgrounds.push(svgEl('rect', { x: 0, y: y0, width: logical, height: rowHeight, class: `row-bg row-${m}` }));

    const stave = new Stave(NUM_W, y0 + extra - STAVE_TOP_TRIM, logical - NUM_W - 2);
    stave.setConfigForLines([
      { visible: false },
      { visible: false },
      { visible: true },
      { visible: false },
      { visible: false },
    ]);
    stave.setBegBarType(BarlineType.NONE);
    stave.setEndBarType(m === rows - 1 ? BarlineType.END : BarlineType.NONE);
    stave.setContext(ctx).draw();
    const lineY = stave.getYForLine(2);

    const num = svgEl('text', { x: 23, y: lineY - 8, 'text-anchor': 'end', class: 'measure-num' });
    num.textContent = String(m + 1);
    svg.appendChild(num);

    const notes = events.map((e) => {
      const note = new StaveNote({ keys: ['b/4'], duration: vfDuration(e), stemDirection: 1 });
      if (e.dotted) Dot.buildAndAttach([note], { all: true });
      return note;
    });
    const first = flatIndex;
    flatIndex += events.length;

    const tuplets = events.flatMap((e, i) => e.triplet === 1
      ? [new Tuplet(notes.slice(i, i + 3), { numNotes: 3, notesOccupied: 2, bracketed: false })]
      : [],
    );
    const voice = new Voice({ numBeats: rhythm.time.beats, beatValue: rhythm.time.unit });
    voice.addTickables(notes);
    const beams = Beam.generateBeams(notes, { groups: beamGroups(rhythm), stemDirection: 1 });
    new Formatter().joinVoices([voice]).formatToStave([voice], stave);
    voice.draw(ctx, stave);
    beams.forEach((b) => b.setContext(ctx).draw());
    tuplets.forEach((t) => t.setContext(ctx).draw());

    const dotY = lineY + 28;
    const centre = (n: StaveNote) => (n.getNoteHeadBeginX() + n.getNoteHeadEndX()) / 2;
    notes.forEach((note, k) => {
      const ev = flat[first + k];
      const glyph = note.getSVGElement();
      glyph?.classList.add('ev');
      glyphs[ev.index] = glyph;
      // Hollow circle under each sounding note, shown only if the note was missed.
      if (!ev.event.rest) {
        const mark = svgEl('circle', { cx: centre(note), cy: dotY, r: DOT_R, class: 'missed-mark' });
        svg.appendChild(mark);
        misses.set(ev.index, mark);
      }
    });

    geoms.push({
      startTick: m * perMeasure,
      endTick: (m + 1) * perMeasure,
      y: dotY,
      points: notes.map((n, k) => ({ tick: flat[first + k].startTick, x: centre(n) })),
      endX: stave.getNoteEndX() - 4,
      minX: NUM_W + 4,
    });
  });

  // Row backgrounds go underneath everything else.
  svg.prepend(...backgrounds);
  const layer = svgEl('g', { class: 'tap-layer' });
  svg.appendChild(layer);

  // A new hit can reassign an earlier double tap. Leave unchanged SVG dots in place.
  let previous: readonly TapDot[] = [];
  let previousMisses: ReadonlySet<number> = new Set();
  function updateMarks(taps: readonly TapDot[] = [], missed: ReadonlySet<number> = new Set()) {
    if (missed !== previousMisses) {
      for (const i of previousMisses) if (!missed.has(i)) misses.get(i)?.classList.remove('on');
      for (const i of missed) if (!previousMisses.has(i)) misses.get(i)?.classList.add('on');
      previousMisses = missed;
    }
    if (taps === previous) return;
    while (layer.childElementCount > taps.length) layer.lastElementChild!.remove();
    taps.forEach((tap, i) => {
      const prev = previous[i];
      if (prev && prev.tick === tap.tick && prev.noteTick === tap.noteTick && prev.grade === tap.grade) return;
      const p = tickToPoint(geoms, tap.tick, tap.noteTick);
      if (!p) return;
      const dot = svgEl('circle', { cx: p.x, cy: p.y, r: DOT_R, class: `tap-dot ${tap.grade}` });
      const old = layer.children[i];
      if (old) old.replaceWith(dot);
      else layer.appendChild(dot);
    });
    previous = taps;
  }
  return { glyphs, backgrounds, updateMarks, rowPx: rowHeight * scale };
}

/** Renders a rhythm one measure per row on a single-line staff, scrolling to follow the playhead. */
export function Notation({ rhythm, current, focusMeasure, taps, missed }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [ready, setReady] = useState(false);
  const [drawing, setDrawing] = useState<ReturnType<typeof drawRhythm> | null>(null);
  const rowPx = drawing?.rowPx;

  const flat = useMemo(() => flatten(rhythm), [rhythm]);
  const triplets = flat.some((note) => note.event.triplet);
  const currentMeasure = current === undefined ? undefined : flat[current]?.measure;

  useEffect(() => {
    void loadFonts().then(() => setReady(true));
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !ready || width < 100) return;
    host.querySelector('svg')?.remove();
    try {
      setDrawing(drawRhythm(host, rhythm, width));
    } catch (err) {
      console.error('Notation render failed', err);
      setDrawing(null);
      host.querySelector('svg')?.remove();
    }
  }, [rhythm, width, ready]);

  useEffect(() => {
    if (!drawing || current === undefined || currentMeasure === undefined) return;
    const glyph = drawing.glyphs[current];
    const row = drawing.backgrounds[currentMeasure];
    glyph?.classList.add('current');
    row.classList.add('current');
    return () => {
      glyph?.classList.remove('current');
      row.classList.remove('current');
    };
  }, [current, currentMeasure, drawing]);

  // Keep the next bar visible when space allows. Reposition on rotation as well.
  const followMeasure = currentMeasure ?? focusMeasure;
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || !rowPx || followMeasure === undefined) return;
    const follow = () => {
      const visible = Math.round(vp.clientHeight / rowPx);
      const top = Math.max(0, followMeasure - (visible >= 3 ? 1 : 0)) * rowPx;
      vp.scrollTo({ top, behavior: 'instant' });
    };
    const observer = new ResizeObserver(follow);
    observer.observe(vp);
    return () => observer.disconnect();
  }, [followMeasure, rowPx]);

  useEffect(() => {
    if (!taps?.length && followMeasure === undefined) viewportRef.current?.scrollTo({ top: 0 });
  }, [taps, followMeasure]);

  useEffect(() => {
    drawing?.updateMarks(taps, missed);
  }, [taps, missed, drawing]);

  const height = rowPx ? `calc(${rowPx}px * min(var(--rows, 3), ${rhythm.measures.length}))` : undefined;
  return (
    <div className={triplets ? 'notation-viewport triplets' : 'notation-viewport'} ref={viewportRef} style={{ height }}>
      <div className="notation" ref={hostRef} aria-label="Ноты" />
    </div>
  );
}
