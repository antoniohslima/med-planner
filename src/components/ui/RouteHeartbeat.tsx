'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { HeartPulseIcon } from '@/components/ui/icons';

export function RouteHeartbeat() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const firstRef = useRef(true);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    queueMicrotask(() => setVisible(true));
    timerRef.current = window.setTimeout(() => setVisible(false), 520);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [pathname]);

  if (!visible) return null;

  return (
    <div className="route-heartbeat" aria-hidden="true">
      <div className="flex flex-col items-center gap-3">
        <span className="heartbeat text-[var(--accent)]">
          <HeartPulseIcon size={44} strokeWidth={2} />
        </span>
        <svg width="180" height="32" viewBox="0 0 180 32" fill="none">
          <path
            className="ecg-line"
            pathLength={1}
            d="M2 16h26l6-10 8 20 6-14 4 4h28l6-10 8 20 6-14 4 4h28l6-10 8 20 6-14 4 4h28"
            stroke="var(--accent)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="text-sm font-medium text-[var(--muted)]">Carregando…</span>
      </div>
    </div>
  );
}
