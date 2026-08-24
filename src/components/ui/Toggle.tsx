'use client';

import type { ButtonHTMLAttributes } from 'react';

import { cn } from './cn';

export interface ToggleProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  checked: boolean;
  onCheckedChange?: (next: boolean) => void;
  label?: string;
  size?: 'sm' | 'md';
}

const sizeMap = {
  sm: {
    track: 'h-[18px] w-[32px]',
    thumb: 'h-[14px] w-[14px]',
    travel: 'translate-x-[14px]',
  },
  md: {
    track: 'h-[22px] w-[40px]',
    thumb: 'h-[16px] w-[16px]',
    travel: 'translate-x-[18px]',
  },
} as const;

export function Toggle({
  checked,
  onCheckedChange,
  disabled,
  label,
  size = 'md',
  className,
  onClick,
  ...rest
}: ToggleProps) {
  const dims = sizeMap[size];
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) onCheckedChange?.(!checked);
      }}
      className={cn(
        'relative inline-flex flex-none items-center rounded-full p-[3px] cursor-pointer',
        'transition-[background-color,box-shadow] duration-[var(--duration-base)] ease-[var(--ease-out)]',
        'focus-visible:outline-none focus-visible:shadow-[var(--ring)]',
        'disabled:cursor-not-allowed disabled:opacity-50',
        dims.track,
        checked ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]',
        className,
      )}
      {...rest}
    >
      <span
        aria-hidden
        className={cn(
          'block rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.25)]',
          'transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)]',
          'will-change-transform',
          dims.thumb,
          checked ? dims.travel : 'translate-x-0',
        )}
      />
    </button>
  );
}
