import { cn } from './cn';

function HeartWithEcg({ size, filled }: { size: number; filled: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="flex-none"
    >
      <path
        d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 0 0 0-7.8Z"
        fill={filled ? 'var(--accent)' : 'transparent'}
        stroke={filled ? 'var(--accent)' : 'var(--faint)'}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M4.5 12h3l1.8-3 3 6 1.8-3h5.4"
        fill="none"
        stroke={filled ? '#ffffff' : 'var(--faint)'}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HeartIncidence({
  level,
  max = 5,
  size = 16,
  label,
  className,
}: {
  level: number;
  max?: number;
  size?: number;
  label?: string;
  className?: string;
}) {
  const filled = Math.max(0, Math.min(max, Math.round(level)));
  return (
    <span
      className={cn('inline-flex items-center gap-[3px]', className)}
      role="img"
      aria-label={label ?? `${filled} de ${max} corações`}
      title={label}
    >
      {Array.from({ length: max }, (_, i) => (
        <HeartWithEcg key={i} size={size} filled={i < filled} />
      ))}
    </span>
  );
}
