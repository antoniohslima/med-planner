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
  LogOutIcon,
  SlidersIcon,
} from '@/components/ui/icons';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';

const TABS = [
  { href: '/', label: 'Hoje', Icon: HomeIcon },
  { href: '/progress', label: 'Progresso', Icon: ChartIcon },
  { href: '/catalog', label: 'Catálogo', Icon: LayersIcon },
  { href: '/preferences', label: 'Ajustes', Icon: SlidersIcon },
] as const;

function initials(email: string): string {
  const local = email.split('@')[0] ?? '';
  const parts = local.split(/[.\-_+]/).filter(Boolean);
  const letters = (parts.length >= 2 ? parts[0][0] + parts[1][0] : local.slice(0, 2)) || 'PU';
  return letters.toUpperCase();
}

function displayName(email: string): string {
  const local = email.split('@')[0] ?? '';
  return local
    .split(/[.\-_+]/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ') || 'Estudante';
}

function Brand({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'h-8 w-8' : 'h-[34px] w-[34px]';
  const icon = size === 'sm' ? 18 : 20;
  const text = size === 'sm' ? 'text-[1.05rem]' : 'text-[1.25rem]';
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span
        className={cn(
          'grid flex-none place-items-center rounded-[10px] bg-[var(--accent)] text-white shadow-[0_2px_6px_rgba(22,163,74,0.3)]',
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
    void createSupabaseBrowserClient()
      .auth.getUser()
      .then(({ data }) => {
        if (!cancelled) setEmail(data.user?.email ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function signOut() {
    await createSupabaseBrowserClient().auth.signOut();
    router.push('/login');
    router.refresh();
  }

  // Onboarding is a standalone, chrome-free flow — no sidebar or nav.
  if (pathname === '/onboarding') {
    return <div className="min-h-dvh bg-[var(--canvas)]">{children}</div>;
  }

  const userName = email ? displayName(email) : 'Estudante';
  const userInitials = email ? initials(email) : 'PU';

  return (
    <div className="flex min-h-dvh bg-[var(--canvas)]">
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
                  'flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[0.9375rem] transition-colors',
                  active
                    ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                    : 'font-medium text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
                )}
              >
                <Icon size={20} className={active ? 'text-[var(--accent)]' : 'text-[var(--faint)]'} />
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
          </div>
          <button
            type="button"
            onClick={signOut}
            className="flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[0.9375rem] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
            Sair
          </button>
        </div>
      </aside>

      {/* ===== Content column ===== */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] px-4 py-3 backdrop-blur-sm md:hidden">
          <Brand size="sm" />
          <button
            type="button"
            onClick={signOut}
            className="grid h-9 w-9 place-items-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            aria-label="Sair"
          >
            <LogOutIcon size={18} />
          </button>
        </header>

        <main className="flex-1 px-4 pb-28 pt-5 md:px-8 md:pb-10 md:pt-8">{children}</main>
      </div>

      {/* ===== Mobile bottom nav ===== */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_95%,transparent)] backdrop-blur-sm md:hidden">
        <div className="flex items-stretch justify-around px-1 pb-[env(safe-area-inset-bottom)]">
          {TABS.map(({ href, label, Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex flex-1 flex-col items-center gap-1 py-3 text-[0.6875rem] font-medium transition-colors',
                  active ? 'text-[var(--accent)]' : 'text-[var(--faint)] hover:text-[var(--muted)]',
                )}
              >
                <Icon size={20} />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
