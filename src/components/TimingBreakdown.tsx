import type { Rhythm } from '../core/rhythm';
import type { ScoreResult } from '../core/scoring';
import { timingSections } from '../core/sections';
import { fmtMs } from '../lib/format';

export function TimingBreakdown({ rhythm, result }: { rhythm: Rhythm; result: ScoreResult }) {
  const sections = timingSections(rhythm, result);
  return (
    <div className="timing-breakdown">
      <table>
        <caption>Тайминг по тактам, мс</caption>
        <thead>
          <tr>
            <th>Такты</th>
            <th>Удары</th>
            <th>Среднее</th>
            <th>Разброс</th>
          </tr>
        </thead>
        <tbody>
          {sections.map(({ first, last, count, total, meanMs, sdMs }) => (
            <tr key={first}>
              <th scope="row">{first}–{last}</th>
              <td>{count}/{total}</td>
              <td>{meanMs === null ? '—' : fmtMs(Math.round(meanMs))}</td>
              <td>{sdMs === null ? '—' : sdMs.toFixed(0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">Минус — раньше, плюс — позже. Без пропусков и лишних ударов.</p>
    </div>
  );
}
