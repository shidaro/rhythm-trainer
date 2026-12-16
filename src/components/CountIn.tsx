interface Props {
  beats: number;
  /** Zero before the first click, then one-based, driven by the audio clock. */
  current: number;
}

export function CountIn({ beats, current }: Props) {
  return (
    <span className="count-in" aria-hidden="true">
      {Array.from({ length: beats }, (_, i) => (
        <span key={i} className={current === i + 1 ? 'active' : current > i + 1 ? 'past' : ''}>
          {i + 1}
        </span>
      ))}
    </span>
  );
}
