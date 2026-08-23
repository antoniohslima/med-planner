import type { HTMLAttributes } from 'react';

import { cn } from './cn';

type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
}

const tones: Record<Tone, string> = {
  neutral: 'bg-[var(--surface-2)] text-[var(--muted)] border border-[var(--border)]',
  accent: 'bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)]',
  success: 'bg-[var(--success-soft)] text-[var(--success-text)] border border-[var(--accent-border)]',
  warning: 'bg-[var(--warning-soft)] text-[var(--warning-text)] border border-[var(--warning-border)]',
  danger: 'bg-[var(--danger-soft)] text-[var(--danger-text)] border border-[var(--danger-border)]',
};

export function Badge({ tone = 'neutral', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold',
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
