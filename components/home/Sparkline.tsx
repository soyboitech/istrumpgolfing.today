// components/home/Sparkline.tsx
interface SparklineProps {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
  ariaLabel?: string;
}

const Sparkline = ({
  values,
  color = '#22c55e',
  width = 64,
  height = 20,
  ariaLabel,
}: SparklineProps) => {
  if (!values || values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const stepX = width / (values.length - 1);
  const points = values
    .map((v, i) => `${i * stepX},${height - ((v - min) / range) * (height - 4) - 2}`)
    .join(' ');
  const lastX = (values.length - 1) * stepX;
  const lastY = height - ((values[values.length - 1] - min) / range) * (height - 4) - 2;

  return (
    <svg
      width={width}
      height={height}
      role="img"
      aria-label={ariaLabel ?? 'Trend sparkline'}
      style={{ display: 'block' }}
    >
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={lastX} cy={lastY} r="2.5" fill={color} />
    </svg>
  );
};

export default Sparkline;
