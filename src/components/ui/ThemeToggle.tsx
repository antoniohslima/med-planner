'use client';

import { useEffect, useState } from 'react';

import { MoonIcon, SunIcon } from '@/components/ui/icons';
import {
  applyTheme,
  readStoredTheme,
  resolveTheme,
  type AccentId,
  type ThemeMode,
} from '@/lib/theme';

export function useThemePreference(): {
  mode: ThemeMode;
  accent: AccentId;
  effective: 'light' | 'dark';
  setMode: (mode: ThemeMode) => void;
  setAccent: (accent: AccentId) => void;
} {
  const [mode, setModeState] = useState<ThemeMode>('auto');
  const [accent, setAccentState] = useState<AccentId>('coral');
  const [effective, setEffective] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const stored = readStoredTheme();
    queueMicrotask(() => {
      setModeState(stored.mode);
      setAccentState(stored.accent);
      setEffective(resolveTheme(stored.mode, new Date()));
    });
    const timer = window.setInterval(() => {
      const current = readStoredTheme();
      setEffective(resolveTheme(current.mode, new Date()));
      if (current.mode === 'auto') {
        applyTheme(current.mode, current.accent);
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  function setMode(next: ThemeMode) {
    setModeState(next);
    setEffective(resolveTheme(next, new Date()));
    applyTheme(next, accent);
  }

  function setAccent(next: AccentId) {
    setAccentState(next);
    applyTheme(mode, next);
  }

  return { mode, accent, effective, setMode, setAccent };
}

export function ThemeToggle({ size = 18 }: { size?: number }) {
  const { effective, setMode } = useThemePreference();
  const next = effective === 'light' ? 'dark' : 'light';
  return (
    <button
      type="button"
      onClick={() => setMode(next)}
      aria-label={effective === 'light' ? 'Mudar para modo escuro' : 'Mudar para modo claro'}
      title={effective === 'light' ? 'Modo escuro' : 'Modo claro'}
      className="grid h-9 w-9 flex-none place-items-center rounded-full text-[var(--muted)] transition-[background-color,color] duration-[var(--duration-fast)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
    >
      {effective === 'light' ? <MoonIcon size={size} /> : <SunIcon size={size} />}
    </button>
  );
}
