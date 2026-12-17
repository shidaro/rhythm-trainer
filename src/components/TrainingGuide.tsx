import type { Exercise } from '../content/exercise';
import { beatTicks, eventTicks } from '../core/rhythm';
import { pulseBar } from '../core/session';

interface Props {
  exercise: Exercise;
  bar: number;
  playing: boolean;
  demonstrating: boolean;
  counting: boolean;
}

export function TrainingGuide({ exercise, bar, playing, demonstrating, counting }: Props) {
  const { task, rhythm } = exercise;
  if (task.mode === 'ear') {
    const step = !playing ? -1 : demonstrating ? 0 : counting ? 1 : 2;
    return (
      <div className="training-guide">
        <div className="ear-steps">
          {['Слушай', 'Отсчёт', 'Повтори'].map((label, i) => (
            <span key={label} className={i === step ? 'active' : ''}>
              <b>{i + 1}</b>{label}
            </span>
          ))}
        </div>
      </div>
    );
  }
  if (task.mode !== 'pulse') return null;
  const clicks = pulseBar(task, bar);
  const hits = Array.from(clicks, () => 0);
  let tick = 0;
  for (const event of rhythm.measures[bar]) {
    if (!event.rest) hits[Math.floor(tick / beatTicks(rhythm.time))]++;
    tick += eventTicks(event);
  }
  return (
    <div className="training-guide">
      <div className="pulse-guide">
        {hits.map((count, i) => (
          <span key={i} className={clicks[i] === 'X' ? 'accented' : ''}>
            <b>{i + 1}</b>
            <span className="hit-count" aria-label={`Ударов: ${count}`}>
              {count === 0 ? '—' : Array.from({ length: count }, (_, j) => <i key={j} />)}
            </span>
          </span>
        ))}
      </div>
      <small className="muted">Цветом выделен акцент. Каждая точка — удар.</small>
    </div>
  );
}
