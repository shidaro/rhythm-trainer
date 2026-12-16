import { READING_SECTIONS } from '../content/reading';
import { fmtDuration, fmtMeasures } from '../lib/format';
import { loadProgress } from '../lib/progress';

interface Props {
  section: number;
  onSectionChange: (index: number) => void;
  offsetMs: number | null;
  onOpenExercise: (id: string) => void;
  onOpenLab: () => void;
  onOpenSettings: () => void;
}

export function Home({ section, onSectionChange, offsetMs, onOpenExercise, onOpenLab, onOpenSettings }: Props) {
  const progress = loadProgress();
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
        <h2 className="section-title">Чтение с листа</h2>
        <div className="reading-sections" role="group" aria-label="Разделы чтения с листа">
          {READING_SECTIONS.map(({ title }, index) => (
            <button key={title} aria-pressed={section === index} onClick={() => onSectionChange(index)}>
              {title}
            </button>
          ))}
        </div>
        <ol className="list">
          {READING_SECTIONS[section].exercises.map((ex, i) => {
            const bars = ex.rhythm.measures.length;
            const duration = (bars * ex.rhythm.time.beats * 60) / ex.bpm;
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
