'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { cn } from '@/components/ui/cn';
import {
  ActivityIcon,
  ChartIcon,
  HomeIcon,
  LayersIcon,
  LibraryIcon,
  LogOutIcon,
  NoteIcon,
  SlidersIcon,
  TargetIcon,
} from '@/components/ui/icons';
import { ReminderScheduler } from '@/components/ui/ReminderScheduler';
import { RouteHeartbeat } from '@/components/ui/RouteHeartbeat';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

const TABS = [
  { href: '/', label: 'Hoje', mobileLabel: 'Hoje', Icon: HomeIcon },
  { href: '/meta', label: 'Minha meta', mobileLabel: 'Meta', Icon: TargetIcon },
  { href: '/questions', label: 'Questões', mobileLabel: 'Questões', Icon: LibraryIcon },
  {
    href: '/notes',
    label: 'Minhas anotações pessoais',
    mobileLabel: 'Anotações',
    Icon: NoteIcon,
  },
  { href: '/progress', label: 'Progresso', mobileLabel: 'Progresso', Icon: ChartIcon },
  { href: '/catalog', label: 'Catálogo', mobileLabel: 'Catálogo', Icon: LayersIcon },
  { href: '/preferences', label: 'Ajustes', mobileLabel: 'Ajustes', Icon: SlidersIcon },
] as const;

function initials(email: string): string {
  const local = email.split('@')[0] ?? '';
  const parts = local.split(/[.\-_+]/).filter(Boolean);
  const letters = (parts.length >= 2 ? parts[0][0] + parts[1][0] : local.slice(0, 2)) || 'PU';
  return letters.toUpperCase();
}

function displayName(email: string): string {
  const local = email.split('@')[0] ?? '';
  return (
    local
      .split(/[.\-_+]/)
      .filter(Boolean)
      .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
      .join(' ') || 'Estudante'
  );
}

function Brand({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'h-8 w-8' : 'h-[34px] w-[34px]';
  const icon = size === 'sm' ? 18 : 20;
  const text = size === 'sm' ? 'text-[1.05rem]' : 'text-[1.25rem]';
  return (
    <Link
      href="/"
      className="group flex items-center gap-2.5 transition-opacity duration-[var(--duration-fast)] hover:opacity-90 focus-visible:outline-none focus-visible:opacity-90"
    >
      <span
        className={cn(
          'grid flex-none place-items-center rounded-[10px] bg-[var(--accent)] text-white shadow-[var(--shadow-accent)]',
          'transition-[transform,box-shadow] duration-[var(--duration-base)] ease-[var(--ease-out)]',
          'group-hover:shadow-[var(--shadow-accent-hover)] group-hover:scale-[1.04]',
          box,
        )}
      >
        <ActivityIcon size={icon} strokeWidth={2.6} />
      </span>
      <span className={cn('font-bold tracking-[-0.03em] text-[var(--text)]', text)}>Pulso</span>
    </Link>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/v1/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { data?: { email?: string } } | null) => {
        if (cancelled) return;
        if (!body?.data) {
          router.push('/login');
          return;
        }
        setEmail(body.data.email ?? null);
      })
      .catch(() => {
        if (!cancelled) router.push('/login');
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function signOut() {
    await fetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.push('/login');
    router.refresh();
  }

  const userName = email ? displayName(email) : 'Estudante';
  const userInitials = email ? initials(email) : 'PU';

  return (
    <div className="flex h-dvh bg-[var(--canvas)] md:overflow-hidden">
      <RouteHeartbeat />
      <ReminderScheduler />
      {/* ===== Desktop / tablet sidebar ===== */}
      <aside className="sticky top-0 hidden h-dvh w-[236px] flex-none flex-col border-r border-[var(--border)] bg-[var(--surface)] px-4 py-5 md:flex">
        <div className="px-2 pb-5">
          <Brand />
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {TABS.map(({ href, label, Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group relative flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[0.9375rem]',
                  'transition-[background-color,color,transform] duration-[var(--duration-fast)] ease-[var(--ease-out)]',
                  'focus-visible:outline-none focus-visible:shadow-[var(--ring)]',
                  active
                    ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                    : 'font-medium text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] hover:translate-x-[2px]',
                )}
              >
                {/* Active indicator — a small dot on the left rail. */}
                <span
                  aria-hidden
                  className={cn(
                    'absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-[var(--accent)]',
                    'transition-[transform,opacity] duration-[var(--duration-base)] ease-[var(--ease-out)] origin-left',
                    active ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0',
                  )}
                />
                <Icon
                  size={20}
                  className={cn(
                    'transition-[color,transform] duration-[var(--duration-fast)] ease-[var(--ease-out)]',
                    active
                      ? 'text-[var(--accent)]'
                      : 'text-[var(--faint)] group-hover:text-[var(--muted)] group-hover:scale-110',
                  )}
                />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-2 border-t border-[var(--border)] pt-3">
          <div className="flex items-center gap-3 px-1 py-1">
            <span className="grid h-9 w-9 flex-none place-items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[0.8125rem] font-bold text-[var(--accent-text)]">
              {userInitials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.8125rem] font-semibold text-[var(--text)]">{userName}</p>
              <p className="truncate text-xs text-[var(--faint)]">Estudante</p>
            </div>
            <ThemeToggle />
          </div>
          <button
            type="button"
            onClick={signOut}
            className="group flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[0.9375rem] font-medium text-[var(--muted)] cursor-pointer transition-[background-color,color] duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
          >
            <LogOutIcon
              size={18}
              className="text-[var(--faint)] transition-colors duration-[var(--duration-fast)] group-hover:text-[var(--muted)]"
            />
            Sair
          </button>
        </div>
      </aside>

      {/* ===== Content column ===== */}
      <div className="flex min-w-0 min-h-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] px-4 py-3 backdrop-blur-sm md:hidden">
          <Brand size="sm" />
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <button
              type="button"
              onClick={signOut}
              className="grid h-9 w-9 place-items-center rounded-full text-[var(--muted)] cursor-pointer transition-[background-color,color] duration-[var(--duration-fast)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
              aria-label="Sair"
            >
              <LogOutIcon size={18} />
            </button>
          </div>
        </header>

        <main className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-4 pb-28 pt-5 md:px-8 md:pb-8 md:pt-8">
          {children}
        </main>
      </div>

      {/* ===== Mobile bottom nav ===== */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_95%,transparent)] backdrop-blur-sm md:hidden">
        <div className="flex items-stretch justify-around px-1 pb-[env(safe-area-inset-bottom)]">
          {TABS.map(({ href, label, mobileLabel, Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group relative flex flex-1 flex-col items-center gap-1 py-3 text-[0.6875rem] font-medium',
                  'transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)]',
                  'focus-visible:outline-none',
                  active ? 'text-[var(--accent)]' : 'text-[var(--faint)] active:text-[var(--muted)]',
                )}
              >
                {/* Active pill behind the icon. */}
                <span
                  aria-hidden
                  className={cn(
                    'absolute top-1.5 h-8 w-12 rounded-full bg-[var(--accent-soft)]',
                    'transition-[transform,opacity] duration-[var(--duration-base)] ease-[var(--ease-out)]',
                    active ? 'scale-100 opacity-100' : 'scale-75 opacity-0',
                  )}
                />
                <Icon
                  size={20}
                  className={cn(
                    'relative transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)]',
                    active && 'scale-110',
                  )}
                />
                <span className="relative">{mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
