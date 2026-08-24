import { cn } from './cn';

type Tone = 'accent' | 'success' | 'warning' | 'danger';

export interface ProgressBarProps {
  value: number;
  max?: number;
  tone?: Tone;
  className?: string;
  /** Adds a subtle shimmer sweep on the filled portion. */
  animated?: boolean;
  'aria-label'?: string;
}

const fills: Record<Tone, string> = {
  accent: 'bg-[var(--accent)]',
  success: 'bg-[var(--success)]',
  warning: 'bg-[var(--warning)]',
  danger: 'bg-[var(--danger)]',
};

export function ProgressBar({
  value,
  max = 100,
  tone = 'accent',
  className,
  animated = false,
  'aria-label': ariaLabel,
}: ProgressBarProps) {
  const pct = max <= 0 ? 0 : Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]', className)}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel}
    >
      <div
        className={cn(
          'relative h-full rounded-full transition-[width] duration-[var(--duration-slow)] ease-[var(--ease-out)]',
          fills[tone],
        )}
        style={{ width: `${pct}%` }}
      >
        {animated && pct > 0 && (
          <span
            aria-hidden
            className="absolute inset-0 rounded-full opacity-70"
            style={{
              backgroundImage:
                'linear-gradient(100deg, transparent 30%, rgba(255,255,255,0.55) 50%, transparent 70%)',
              backgroundSize: '200% 100%',
              animation: 'shimmer 1.8s cubic-bezier(0.65, 0, 0.35, 1) infinite',
            }}
          />
        )}
      </div>
    </div>
  );
}
