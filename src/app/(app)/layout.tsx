'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';

import { ThemeToggle } from '@/components/ThemeToggle';
import { cn } from '@/components/ui/cn';
import { CalendarIcon, ChartIcon, LayersIcon, LogOutIcon, SlidersIcon } from '@/components/ui/icons';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';

const TABS = [
  { href: '/', label: 'Hoje', Icon: CalendarIcon },
  { href: '/catalog', label: 'Catálogo', Icon: LayersIcon },
  { href: '/progress', label: 'Progresso', Icon: ChartIcon },
  { href: '/preferences', label: 'Ajustes', Icon: SlidersIcon },
] as const;

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  async function signOut() {
    await createSupabaseBrowserClient().auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const onboarding = pathname === '/onboarding';

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--canvas)_92%,transparent)] px-4 py-3.5 backdrop-blur-sm">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="grid h-7 w-7 place-items-center rounded-[--radius-sm] bg-[var(--accent)] text-white">
            <CalendarIcon size={15} />
          </span>
          <span className="text-[0.9375rem] font-semibold tracking-[-0.02em] text-[var(--text)]">Med Planner</span>
        </Link>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <button
            type="button"
            onClick={signOut}
            className="grid h-9 w-9 place-items-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            aria-label="Sair"
          >
            <LogOutIcon size={18} />
          </button>
        </div>
      </header>

      <main className="flex-1 px-4 pb-28 pt-5">{children}</main>

      {!onboarding && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--canvas)_95%,transparent)] backdrop-blur-sm">
          <div className="mx-auto flex max-w-xl items-stretch justify-around px-1 pb-[env(safe-area-inset-bottom)]">
            {TABS.map(({ href, label, Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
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
      )}
    </div>
  );
}
