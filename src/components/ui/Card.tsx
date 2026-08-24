import type { HTMLAttributes } from 'react';

import { cn } from './cn';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export function Card({ interactive = false, className, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)]',
        interactive &&
          'cursor-pointer transition-[transform,box-shadow,border-color] ' +
            'duration-[var(--duration-base)] ease-[var(--ease-out)] ' +
            'hover:-translate-y-[2px] hover:shadow-[var(--shadow-hover)] ' +
            'hover:border-[var(--border-strong)] ' +
            'focus-visible:outline-none focus-visible:shadow-[var(--ring)] ' +
            'active:translate-y-0 active:duration-[var(--duration-instant)]',
        className,
      )}
      {...props}
    />
  );
}
