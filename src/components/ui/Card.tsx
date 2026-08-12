import type { HTMLAttributes } from 'react';

import { cn } from './cn';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export function Card({ interactive = false, className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-[--radius-lg] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-1)]',
        interactive && 'transition-shadow duration-150 hover:shadow-[var(--shadow-2)]',
        className,
      )}
      {...props}
    />
  );
}
