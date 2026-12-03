export interface TrendPoint {
  date: string;
  value: number;
}

export function TrendChart({
  points,
  label,
  unit,
}: {
  points: TrendPoint[];
  label: string;
  unit?: string;
}) {
  if (points.length < 2) {
    return <p className="text-xs text-steel">Two sessions are needed before a trend appears.</p>;
  }
  const width = 320;
  const height = 84;
  const pad = 10;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (index: number) => pad + (index / (points.length - 1)) * (width - pad * 2);
  const y = (value: number) => height - pad - ((value - min) / span) * (height - pad * 2);
  const path = points
    .map(
      (point, index) =>
        `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`,
    )
    .join(' ');

  return (
    <figure className="space-y-1">
      <figcaption className="flex items-baseline justify-between text-xs text-steel">
        <span>{label}</span>
        <span className="num">
          {min}
          {unit ?? ''} – {max}
          {unit ?? ''}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-20 w-full text-iron"
        role="img"
        aria-label={`${label} over ${points.length} sessions`}
      >
        <path d={path} fill="none" stroke="currentColor" strokeWidth="2" />
        {points.map((point, index) => (
          <circle
            key={`${point.date}-${index}`}
            cx={x(index)}
            cy={y(point.value)}
            r="2.5"
            className="fill-signal"
          />
        ))}
      </svg>
      <p className="num flex justify-between text-[11px] text-steel">
        <span>{points[0]?.date}</span>
        <span>{points.at(-1)?.date}</span>
      </p>
    </figure>
  );
}
