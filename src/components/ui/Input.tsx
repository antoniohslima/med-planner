'use client';

import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';

import { cn } from './cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Optional leading icon (rendered inside the field, left aligned). */
  leadingIcon?: ReactNode;
  /** Optional trailing element — icon button, unit, spinner. */
  trailing?: ReactNode;
  /** Danger state — red border + focus ring. */
  invalid?: boolean;
}

const base =
  'peer h-11 w-full rounded-[var(--radius-md)] border bg-[var(--surface)] px-3.5 ' +
  'text-[0.9375rem] text-[var(--text)] placeholder:text-[var(--faint)] ' +
  'transition-[border-color,box-shadow,background-color] duration-[var(--duration-fast)] ease-[var(--ease-out)] ' +
  'focus:outline-none ' +
  'disabled:cursor-not-allowed disabled:opacity-60 disabled:bg-[var(--surface-2)]';

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { leadingIcon, trailing, invalid, className, ...rest },
  ref,
) {
  const stateClasses = invalid
    ? 'border-[var(--danger)] focus:border-[var(--danger)] focus:shadow-[var(--ring-danger)]'
    : 'border-[var(--border-strong)] hover:border-[var(--text)]/25 focus:border-[var(--accent)] focus:shadow-[var(--ring)]';

  if (!leadingIcon && !trailing) {
    return (
      <input ref={ref} className={cn(base, stateClasses, className)} {...rest} />
    );
  }

  return (
    <div className="relative flex items-center">
      {leadingIcon && (
        <span
          aria-hidden
          className="pointer-events-none absolute left-3 flex items-center text-[var(--faint)] peer-focus:text-[var(--muted)]"
        >
          {leadingIcon}
        </span>
      )}
      <input
        ref={ref}
        className={cn(
          base,
          stateClasses,
          leadingIcon ? 'pl-10' : undefined,
          trailing ? 'pr-11' : undefined,
          className,
        )}
        {...rest}
      />
      {trailing && (
        <span className="absolute right-1 flex items-center">{trailing}</span>
      )}
    </div>
  );
});
