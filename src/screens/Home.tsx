import { COURSES } from '../content/catalog';
import type { Mode } from '../content/catalog';
import { pulsesPerBar } from '../core/rhythm';
import { fmtDuration, fmtMeasures } from '../lib/format';
import { loadProgress } from '../lib/progress';

interface Props {
  mode: Mode;
  onModeChange: (mode: Mode) => void;
  section: number;
  onSectionChange: (index: number) => void;
  offsetMs: number | null;
  onOpenExercise: (id: string) => void;
  onGenerator: () => void;
  onOpenLab: () => void;
  onOpenSettings: () => void;
}

export function Home({ mode, onModeChange, section, onSectionChange, offsetMs, onOpenExercise, onGenerator, onOpenLab, onOpenSettings }: Props) {
  const progress = loadProgress();
  const { title, sections } = COURSES[mode];
  return (
    <main className="app">
      <header className="top">
        <h1>Тренажёр ритма</h1>
        <button className="icon" onClick={onOpenSettings} aria-label="Настройки">
          ⚙︎
        </button>
      </header>

      {offsetMs === null && (
        <button className="card banner" onClick={onOpenLab}>
          <strong>Сначала калибровка</strong>
          <span>Послушай 4 щелчка, затем тапни 16 раз в такт метроному.</span>
        </button>
      )}

      <section>
        <div className="courses" role="group" aria-label="Режим тренировки">
          {(['pulse', 'ear', 'reading'] as const).map((key) => (
            <button key={key} aria-pressed={mode === key} onClick={() => onModeChange(key)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {key === 'pulse' && <path d="M2 12h4l3-9 5 18 3-9h5" />}
                {key === 'ear' && <path d="M3 16v-5a9 9 0 0 1 18 0v5M3 13h4v7H5a2 2 0 0 1-2-2zM21 13h-4v7h2a2 2 0 0 0 2-2z" />}
                {key === 'reading' && <path d="M9 17V5l12-2v12M9 9l12-2M9 17a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0M21 15a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0" />}
              </svg>
              <span>{COURSES[key].title}</span>
            </button>
          ))}
        </div>
        {mode === 'reading' && (
          <button className="row generator-link" onClick={onGenerator}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-3.5M14 9c1-2 2-3 4-3h3m-3-3 3 3-3 3" />
            </svg>
            <span className="title">Генератор ритмов</span>
            <span aria-hidden>→</span>
          </button>
        )}
        <div className="reading-sections" role="group" aria-label={title}>
          {sections.map(({ title }, index) => (
            <button key={title} aria-pressed={section === index} onClick={() => onSectionChange(index)}>
              {title}
            </button>
          ))}
        </div>
        <ol className="list">
          {sections[section].exercises.map((ex, i) => {
            const bars = ex.rhythm.measures.length;
            const length = mode === 'ear' ? 2 * (bars + 1) : bars;
            const duration = (length * pulsesPerBar(ex.rhythm.time) * 60) / ex.bpm;
            const best = progress[ex.id];
            return (
              <li key={ex.id}>
                <button className="row" onClick={() => onOpenExercise(ex.id)}>
                  <span className="num">{i + 1}</span>
                  <span className="title">
                    {ex.title}
                    <small className="exercise-meta">{fmtMeasures(bars)} · {ex.bpm} BPM · {fmtDuration(duration)}</small>
                  </span>
                  <span className="row-best">
                    <span className="row-stars" aria-label={best ? `${best.stars} из 3` : 'не пройдено'}>
                      {[1, 2, 3].map((s) => (
                        <span key={s} className={best && s <= best.stars ? 'on' : ''}>★</span>
                      ))}
                    </span>
                    {best && <small className="exercise-meta">{best.score}%{best.bpm && ` · ${best.bpm} BPM`}</small>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      <button className="row lab-link" onClick={onOpenLab}>
        <span className="title">Калибровка и проверка тайминга</span>
        <span className="muted">{offsetMs === null ? 'не настроено' : `${offsetMs.toFixed(0)} мс`}</span>
      </button>
    </main>
  );
}
