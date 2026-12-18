import { useState } from 'react';
import {
  beatsIn,
  canVary,
  DEFAULT_GENERATOR,
  LENGTHS,
  LEVELS,
  METERS,
  optionError,
  patterns,
  preset,
} from '../core/generator';
import type { Generated, GeneratorOptions, Group, Meter } from '../core/generator';
import { fmtDuration, fmtMeasures } from '../lib/format';

interface Props {
  last: Generated | null;
  onBack: () => void;
  onCreate: (options: GeneratorOptions) => void;
  onResume: () => void;
}

export function Generator({ last, onBack, onCreate, onResume }: Props) {
  const [options, setOptions] = useState(last?.options ?? DEFAULT_GENERATOR);
  const { meter, bars, bpm, groups, rests } = options;
  const available = patterns(meter);
  const update = (patch: Partial<GeneratorOptions>) => setOptions({ ...options, ...patch });
  const error = optionError(options);
  const duration = fmtDuration((bars * beatsIn(meter) * 60) / bpm);
  const level = LEVELS.findIndex((_, i) => {
    const p = preset(meter, i);
    return p.rests === rests && p.groups.length === groups.length && groups.every((g) => p.groups.includes(g));
  });
  const changeMeter = (next: Meter) => {
    const allowed = patterns(next);
    const keep = groups.filter((g) => allowed[g]);
    update({ meter: next, ...(level >= 0 ? preset(next, level) : { groups: keep }) });
  };

  return (
    <main className="app generator">
      <header className="top">
        <button className="back" onClick={onBack} aria-label="Назад">
          ←
        </button>
        <h1>Генератор ритмов</h1>
      </header>
      <section className="card setting">
        <div className="gen-line">
          <label>
            Размер
            <select value={meter} onChange={(e) => changeMeter(e.target.value as Meter)}>
              {METERS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <label>
            Тактов
            <select value={bars} onChange={(e) => update({ bars: Number(e.target.value) as typeof bars })}>
              {LENGTHS.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="gen-tempo">
          <span>Темп</span>
          <div className="tempo">
            <button
              disabled={bpm === 40}
              aria-label="Медленнее"
              onClick={() => update({ bpm: Math.max(40, bpm - 5) })}
            >
              −
            </button>
            <span>
              <strong>{bpm}</strong> BPM
            </span>
            <button
              disabled={bpm === 200}
              aria-label="Быстрее"
              onClick={() => update({ bpm: Math.min(200, bpm + 5) })}
            >
              +
            </button>
          </div>
        </div>
        <input
          aria-label="Темп"
          type="range"
          min={40}
          max={200}
          step={5}
          value={bpm}
          onChange={(e) => update({ bpm: Number(e.target.value) })}
        />
        {meter.endsWith('/8') && <p className="muted">Один щелчок — четверть с точкой.</p>}
      </section>
      <section className="card setting">
        <h2>Сложность</h2>
        <div className="gen-levels" role="group" aria-label="Сложность">
          {LEVELS.map((name, i) => (
            <button key={name} aria-pressed={i === level} onClick={() => update(preset(meter, i))}>
              {name}
            </button>
          ))}
        </div>
        <h2>Группы нот {level < 0 && <small className="muted"> · Свой набор</small>}</h2>
        <div className="gen-groups">
          {(Object.keys(available) as Group[]).map(
            (g) =>
              available[g] && (
                <label key={g}>
                  <input
                    type="checkbox"
                    checked={groups.includes(g)}
                    onChange={(e) =>
                      update({ groups: e.target.checked ? [...groups, g] : groups.filter((item) => item !== g) })
                    }
                  />
                  {available[g].label}
                </label>
              ),
          )}
          <label>
            <input type="checkbox" checked={rests} onChange={() => update({ rests: !rests })} />
            Паузы
          </label>
        </div>
        {groups.includes('sync') && !error && (
          <p className="muted">
            {meter.endsWith('/8')
              ? 'Синкопа — восьмая, четверть с точкой и четверть.'
              : 'Синкопа — восьмая, четверть и восьмая.'}
          </p>
        )}
        {error ? (
          <p className="miss" role="alert">
            {error}
          </p>
        ) : (
          !canVary(options) && (
            <p className="muted">Рисунок одинаков во всех тактах. Для разнообразия добавь группу нот или паузы.</p>
          )
        )}
      </section>
      <button className="primary" disabled={!!error} onClick={() => onCreate(options)}>
        Создать ритм · {duration}
      </button>
      {last && (
        <button className="row" onClick={onResume}>
          <span className="title">
            Последний ритм
            <small className="exercise-meta">
              {last.options.meter} · {fmtMeasures(last.options.bars)} · {last.options.bpm} BPM
            </small>
          </span>
          <span aria-hidden>→</span>
        </button>
      )}
    </main>
  );
}
