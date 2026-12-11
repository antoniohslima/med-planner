import { cn } from './cn';
import { BRAND_CORAL } from './PulsoLogo';

const BEAT =
  '0,45 70,45 82,38 92,52 100,45 118,45 128,12 140,72 148,45 200,45 270,45 282,38 292,52 300,45 318,45 328,12 340,72 348,45 400,45';

function shifted(points: string, dx: number): string {
  return points
    .split(' ')
    .map((pair) => {
      const [x, y] = pair.split(',');
      return `${Number(x) + dx},${y}`;
    })
    .join(' ');
}

export function EcgMonitor({
  color = BRAND_CORAL,
  className,
}: {
  color?: string;
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={cn('overflow-hidden', className)}>
      <svg
        viewBox="0 0 800 90"
        preserveAspectRatio="none"
        className="ecg-scroll block h-full w-[200%]"
      >
        <polyline
          points={`${BEAT} ${shifted(BEAT, 400)}`}
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}
