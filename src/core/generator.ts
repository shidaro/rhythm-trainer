import { exercise } from '../content/exercise';
import { pulsesPerBar } from './rhythm';

export const METERS = ['2/4', '3/4', '4/4', '5/4', '6/8', '9/8', '12/8'] as const;
export const LENGTHS = [4, 8, 16, 32] as const;
export type Meter = (typeof METERS)[number];
type Length = (typeof LENGTHS)[number];
export type Group = 'beat' | 'long' | 'eighths' | 'sixteenths' | 'triplets' | 'mixed' | 'sync';
export interface GeneratorOptions {
  meter: Meter;
  bars: Length;
  bpm: number;
  groups: Group[];
  rests: boolean;
}

export interface Generated {
  options: GeneratorOptions;
  source: string;
}

export const LEVELS = ['Лёгкий', 'Средний', 'Сложный'] as const;

export function patterns(meter: Meter) {
  const compound = meter.endsWith('/8');
  return {
    beat: { label: compound ? 'Четверти с точкой' : 'Четверти', notes: compound ? 'q.' : 'q' },
    long: { label: compound ? 'Половинные с точкой' : 'Половинные', notes: compound ? 'h.' : 'h' },
    eighths: { label: 'Восьмые', notes: compound ? '8 8 8' : '8 8' },
    sixteenths: compound ? null : { label: 'Шестнадцатые', notes: '16 16 16 16' },
    triplets: compound ? null : { label: 'Триоли', notes: 'tri' },
    mixed: compound ? { label: 'Четверть и восьмая', notes: 'q 8' } : null,
    sync: { label: 'Синкопы', notes: compound ? '8 q. q' : '8 q 8' },
  };
}

export function beatsIn(meter: Meter) {
  const [beats, unit] = meter.split('/').map(Number);
  return pulsesPerBar({ beats, unit: unit === 8 ? 8 : 4 });
}

// A level is a shortcut for the same switches that the player can edit.
export function preset(meter: Meter, level: number): Pick<GeneratorOptions, 'groups' | 'rests'> {
  const groups: Group[] = ['beat', 'long'];
  if (level >= 1) groups.push('eighths');
  if (level >= 1 && meter.endsWith('/8')) groups.push('mixed');
  if (level >= 2) {
    groups.push('sync');
    if (meter.endsWith('/4')) groups.push('sixteenths', 'triplets');
  }
  return { groups, rests: level >= 1 };
}

export const DEFAULT_GENERATOR: GeneratorOptions = { meter: '4/4', bars: 8, bpm: 80, ...preset('4/4', 1) };

const span = (group: Group) => (group === 'long' || group === 'sync' ? 2 : 1);

export function optionError({ meter, groups, rests }: GeneratorOptions) {
  if (!groups.length) return 'Выбери хотя бы одну группу нот.';
  if (!groups.some((g) => span(g) === 1)) {
    if (beatsIn(meter) % 2) return 'Для нечётного числа долей добавь группу длиной в одну долю.';
    if (rests && beatsIn(meter) === 2 && !groups.includes('sync')) {
      return 'Для пауз добавь более короткие ноты, чтобы в такте остался хотя бы один удар.';
    }
  }
  return null;
}

export function canVary({ groups, rests }: GeneratorOptions) {
  return rests || groups.length > 1 || groups.includes('mixed');
}

/** Build whole pulses, reserving a single pulse for the end of odd meters.
 * Use each requested group before filling the remaining space at random. */
function build(options: GeneratorOptions, random: () => number): Generated {
  const error = optionError(options);
  if (error) throw Error(error);
  const { meter, groups, bars, rests } = options;
  const patternsByGroup = patterns(meter);
  const beats = beatsIn(meter);
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
  const unused = new Set(groups);
  const measures: string[][] = [];
  for (let bar = 0; bar < bars; bar++) {
    const tokens: string[] = [];
    let left = beats;
    while (left) {
      const fits = groups.filter((g) => span(g) <= left);
      const fresh = fits.filter((g) => unused.has(g));
      const group = pick(fresh.length ? fresh : fits);
      unused.delete(group);
      let notes = patternsByGroup[group]!.notes;
      if (group === 'mixed' && random() < 0.5) notes = '8 q';
      if (group === 'sixteenths' && groups.includes('eighths')) {
        notes = pick(['16 16 8', '8 16 16', notes]);
      }
      tokens.push(...notes.split(' '));
      left -= span(group);
    }
    measures.push(tokens);
  }
  // Insert pauses only after filling the bars. Never silence the only attack
  // in a bar, and preserve triplet groups whenever another note can rest.
  if (rests) {
    const candidates = measures.filter((bar) => bar.length > 1);
    const required = pick(candidates);
    for (const bar of candidates) {
      if (bar !== required && random() >= 0.3) continue;
      const indices = bar.map((_, i) => i);
      const regular = indices.filter((i) => bar[i] !== 'tri');
      const i = pick(regular.length ? regular : indices);
      bar[i] = bar[i] === 'tri' ? 'qr' : bar[i] + 'r';
    }
  }
  return { options, source: meter + ': ' + measures.map((bar) => bar.join(' ')).join(' | ') };
}

export function generate(options: GeneratorOptions, previous?: string, random = Math.random): Generated {
  let next = build(options, random);
  for (let i = 0; i < 3 && next.source === previous && canVary(options); i++) {
    next = build(options, random);
  }
  if (next.source === previous && canVary(options)) {
    // A very small pool (e.g. just quarters with pauses) may repeat even after a retry.
    const measures = next.source.split(': ')[1].split(' | ');
    if (new Set(measures).size > 1) {
      measures.push(measures.shift()!);
    } else if (options.rests) {
      measures[0] = measures[0].replace('r', '');
    } else {
      const beats = beatsIn(options.meter);
      const pool = patterns(options.meter);
      const alternatives = options.groups
        .filter((g) => beats % span(g) === 0)
        .map((g) =>
          Array(beats / span(g))
            .fill(pool[g]!.notes)
            .join(' '),
        );
      if (options.groups.includes('mixed')) alternatives.push(Array(beats).fill('8 q').join(' '));
      measures[0] = alternatives.find((bar) => bar !== measures[0])!;
    }
    next = { options, source: options.meter + ': ' + measures.join(' | ') };
  }
  return next;
}

export function generatedExercise({ options, source }: Generated) {
  return exercise('generated', 'Свой ритм', 'Послушай рисунок или сыграй его с листа.', options.bpm, source);
}
