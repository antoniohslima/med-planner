import type { ButtonHTMLAttributes } from 'react';

import { cn } from './cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'icon';
type Size = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  block?: boolean;
}

const base =
  'group/btn relative inline-flex items-center justify-center gap-2 font-medium ' +
  'rounded-[var(--radius-md)] cursor-pointer select-none whitespace-nowrap ' +
  'transition-[background-color,border-color,color,transform,box-shadow,opacity] ' +
  'duration-[var(--duration-fast)] ease-[var(--ease-out)] ' +
  'active:translate-y-px active:duration-[var(--duration-instant)] ' +
  'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none ' +
  'focus-visible:outline-none focus-visible:shadow-[var(--ring)]';

const variants: Record<Variant, string> = {
  primary:
    'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-[var(--shadow-accent)] ' +
    'hover:bg-[var(--accent-hover)] hover:shadow-[var(--shadow-accent-hover)] ' +
    'hover:-translate-y-[1px] active:shadow-[var(--shadow-accent)]',
  secondary:
    'bg-[var(--surface)] text-[var(--text)] border border-[var(--border-strong)] ' +
    'hover:bg-[var(--surface-2)] hover:border-[var(--text)]/25 ' +
    'hover:shadow-[var(--shadow-1)] hover:-translate-y-[1px]',
  ghost:
    'bg-transparent text-[var(--muted)] ' +
    'hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
  danger:
    'bg-transparent text-[var(--danger)] border border-[var(--border)] ' +
    'hover:bg-[var(--danger-soft)] hover:border-[var(--danger)] hover:text-[var(--danger-text)] ' +
    'hover:shadow-[var(--shadow-danger)] focus-visible:shadow-[var(--ring-danger)]',
  icon:
    'bg-transparent text-[var(--muted)] rounded-full ' +
    'hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
};

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-[0.8125rem]',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-5 text-[0.95rem]',
};

const iconSizes: Record<Size, string> = {
  sm: 'h-8 w-8 p-0',
  md: 'h-9 w-9 p-0',
  lg: 'h-11 w-11 p-0',
};

export function Button({
  variant = 'primary',
  size = 'md',
  block = false,
  className,
  type,
  ...props
}: ButtonProps) {
  const isIcon = variant === 'icon';
  return (
    <button
      type={type ?? 'button'}
      className={cn(
        base,
        variants[variant],
        isIcon ? iconSizes[size] : sizes[size],
        block && 'w-full',
        className,
      )}
      {...props}
    />
  );
}
