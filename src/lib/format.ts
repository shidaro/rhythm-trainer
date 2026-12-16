/** Signed milliseconds with a real minus sign, e.g. "+12", "−40", "0". */
export const fmtMs = (ms: number) => `${ms > 0 ? '+' : ms < 0 ? '−' : ''}${Math.abs(ms).toFixed(0)}`;

export function fmtDuration(seconds: number): string {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

const bars = new Intl.PluralRules('ru');
export function fmtMeasures(count: number): string {
  const form = bars.select(count);
  return `${count} ${form === 'one' ? 'такт' : form === 'few' ? 'такта' : 'тактов'}`;
}
