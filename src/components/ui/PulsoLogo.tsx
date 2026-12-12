import { cn } from './cn';

export const BRAND_CORAL = '#ff5a5f';

export function PulsoHeart({
  size = 32,
  heartColor = BRAND_CORAL,
  traceColor = '#ffffff',
  pulsing = false,
  className,
}: {
  size?: number;
  heartColor?: string;
  traceColor?: string;
  pulsing?: boolean;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={cn('flex-none', pulsing && 'heart-pulse', className)}
    >
      <path
        d="M24 42S6 30 6 17.5C6 10.6 11.4 6 17.5 6c3 0 5.4 1.4 6.5 3.4C25.1 7.4 27.5 6 30.5 6 36.6 6 42 10.6 42 17.5 42 30 24 42 24 42z"
        fill={heartColor}
      />
      <polyline
        points="10,23 17,23 20,16 24,29 27,23 38,23"
        fill="none"
        stroke={traceColor}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PulsoLogo({
  heartSize = 32,
  textClassName = 'text-[1.375rem]',
  heartColor,
  traceColor,
  pulsing = false,
  className,
}: {
  heartSize?: number;
  textClassName?: string;
  heartColor?: string;
  traceColor?: string;
  pulsing?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <PulsoHeart
        size={heartSize}
        heartColor={heartColor}
        traceColor={traceColor}
        pulsing={pulsing}
      />
      <span className={cn('font-display font-extrabold tracking-[-0.02em]', textClassName)}>
        Pulso
      </span>
    </span>
  );
}
