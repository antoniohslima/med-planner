'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { cn } from '@/components/ui/cn';
import {
  ActivityIcon,
  ChartIcon,
  HelpCircleIcon,
  HomeIcon,
  LayersIcon,
  LibraryIcon,
  LogOutIcon,
  MenuIcon,
  NoteIcon,
  SlidersIcon,
  TargetIcon,
  TrophyIcon,
  UsersIcon,
  XIcon,
} from '@/components/ui/icons';
import { ReminderScheduler } from '@/components/ui/ReminderScheduler';
import { RouteHeartbeat } from '@/components/ui/RouteHeartbeat';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

const TABS = [
  { href: '/', label: 'Hoje', Icon: HomeIcon },
  { href: '/meta', label: 'Minha meta', Icon: TargetIcon },
  { href: '/questions', label: 'Questões', Icon: LibraryIcon },
  { href: '/notes', label: 'Minhas anotações pessoais', Icon: NoteIcon },
  { href: '/progress', label: 'Progresso', Icon: ChartIcon },
  { href: '/conquistas', label: 'Conquistas', Icon: TrophyIcon },
  { href: '/social', label: 'Social', Icon: UsersIcon },
  { href: '/catalog', label: 'Catálogo', Icon: LayersIcon },
  { href: '/preferences', label: 'Ajustes', Icon: SlidersIcon },
] as const;

const SECONDARY_TABS = [
  { href: '/suporte', label: 'Suporte e ajuda', Icon: HelpCircleIcon },
] as const;

type NavigationTab = (typeof TABS)[number] | (typeof SECONDARY_TABS)[number];

function isTabActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));
}

function DesktopNavigationItem({
  tab,
  active,
}: {
  tab: NavigationTab;
  active: boolean;
}) {
  const { href, label, Icon } = tab;
  return (
    <Link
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
}

function MobileNavigationItem({
  tab,
  active,
  index,
  onNavigate,
}: {
  tab: NavigationTab;
  active: boolean;
  index: number;
  onNavigate: () => void;
}) {
  const { href, label, Icon } = tab;
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      style={{ '--i': index } as CSSProperties}
      className={cn(
        'group relative flex items-center gap-3.5 rounded-[12px] px-3.5 py-3 text-base',
        'transition-[background-color,color] duration-[var(--duration-fast)] ease-[var(--ease-out)]',
        'focus-visible:outline-none focus-visible:shadow-[var(--ring)]',
        active
          ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
          : 'font-medium text-[var(--muted)] active:bg-[var(--surface-2)]',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-[var(--accent)]',
          'transition-[transform,opacity] duration-[var(--duration-base)] ease-[var(--ease-out)] origin-left',
          active ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0',
        )}
      />
      <Icon
        size={22}
        className={cn(
          'flex-none transition-colors duration-[var(--duration-fast)]',
          active ? 'text-[var(--accent)]' : 'text-[var(--faint)]',
        )}
      />
      {label}
    </Link>
  );
}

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

function Brand({ size = 'md', onClick }: { size?: 'sm' | 'md'; onClick?: () => void }) {
  const box = size === 'sm' ? 'h-8 w-8' : 'h-[34px] w-[34px]';
  const icon = size === 'sm' ? 18 : 20;
  const text = size === 'sm' ? 'text-[1.05rem]' : 'text-[1.25rem]';
  return (
    <Link
      href="/"
      onClick={onClick}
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setMenuOpen(false);
  }
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);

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

  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    drawerCloseRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (event.key !== 'Tab' || !drawerRef.current) return;
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [menuOpen]);

  function closeMenu() {
    setMenuOpen(false);
    menuButtonRef.current?.focus();
  }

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
      <aside className="sticky top-0 hidden h-dvh w-[236px] flex-none flex-col border-r border-[var(--border)] bg-[var(--surface)] px-4 py-5 md:flex">
        <div className="px-2 pb-5">
          <Brand />
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {TABS.map((tab) => (
            <DesktopNavigationItem key={tab.href} tab={tab} active={isTabActive(pathname, tab.href)} />
          ))}
        </nav>

        <nav
          aria-label="Suporte"
          className="flex flex-col gap-1 border-t border-[var(--border)] py-3"
        >
          {SECONDARY_TABS.map((tab) => (
            <DesktopNavigationItem key={tab.href} tab={tab} active={isTabActive(pathname, tab.href)} />
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-2 border-t border-[var(--border)] pt-3">
          <div className="flex items-center gap-3 px-1 py-1">
            <span className="grid h-9 w-9 flex-none place-items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[0.8125rem] font-bold text-[var(--accent-text)]">
              {userInitials}
            </span>
            <Link href="/perfil" className="min-w-0 flex-1 rounded-[8px] focus-visible:outline-none focus-visible:shadow-[var(--ring)]">
              <p className="truncate text-[0.8125rem] font-semibold text-[var(--text)]">{userName}</p>
              <p className="truncate text-xs text-[var(--faint)]">Ver meu perfil</p>
            </Link>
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

      <div className="flex min-w-0 min-h-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] px-3 py-3 backdrop-blur-sm md:hidden">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir menu"
            aria-expanded={menuOpen}
            aria-controls="menu-mobile"
            className="grid h-10 w-10 flex-none place-items-center rounded-full text-[var(--text)] cursor-pointer transition-[background-color,color] duration-[var(--duration-fast)] hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
          >
            <MenuIcon size={22} />
          </button>
          <Brand size="sm" />
        </header>

        <main className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-5 md:px-8 md:pb-8 md:pt-8">
          {children}
        </main>
      </div>

      {menuOpen && (
        <div
          className="fixed inset-0 z-40 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navegação"
        >
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={closeMenu}
            className="fade-in absolute inset-0 h-full w-full cursor-default bg-[color-mix(in_srgb,var(--canvas)_70%,transparent)] backdrop-blur-sm"
          />
          <div
            ref={drawerRef}
            id="menu-mobile"
            className="drawer-in absolute inset-y-0 left-0 flex w-[min(320px,85vw)] flex-col border-r border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-3)]"
          >
            <div className="flex items-center justify-between px-5 pb-3 pt-[calc(1.25rem+env(safe-area-inset-top))]">
              <Brand onClick={() => setMenuOpen(false)} />
              <button
                ref={drawerCloseRef}
                type="button"
                onClick={closeMenu}
                aria-label="Fechar menu"
                className="group grid h-10 w-10 flex-none place-items-center rounded-full text-[var(--muted)] cursor-pointer transition-[background-color,color] duration-[var(--duration-fast)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
              >
                <XIcon
                  size={20}
                  className="transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)] group-hover:rotate-90"
                />
              </button>
            </div>

            <nav className="stagger-children flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-2">
              {TABS.map((tab, index) => (
                <MobileNavigationItem
                  key={tab.href}
                  tab={tab}
                  active={isTabActive(pathname, tab.href)}
                  index={index}
                  onNavigate={() => setMenuOpen(false)}
                />
              ))}
              <div aria-hidden className="my-2 border-t border-[var(--border)]" />
              {SECONDARY_TABS.map((tab, index) => (
                <MobileNavigationItem
                  key={tab.href}
                  tab={tab}
                  active={isTabActive(pathname, tab.href)}
                  index={TABS.length + index}
                  onNavigate={() => setMenuOpen(false)}
                />
              ))}
            </nav>

            <div className="flex flex-col gap-2 border-t border-[var(--border)] px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
              <div className="flex items-center gap-3 px-1 py-1">
                <span className="grid h-9 w-9 flex-none place-items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[0.8125rem] font-bold text-[var(--accent-text)]">
                  {userInitials}
                </span>
                <Link
                  href="/perfil"
                  onClick={() => setMenuOpen(false)}
                  className="min-w-0 flex-1 rounded-[8px] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
                >
                  <p className="truncate text-[0.8125rem] font-semibold text-[var(--text)]">{userName}</p>
                  <p className="truncate text-xs text-[var(--faint)]">Ver meu perfil</p>
                </Link>
                <ThemeToggle />
              </div>
              <button
                type="button"
                onClick={signOut}
                className="group flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[0.9375rem] font-medium text-[var(--muted)] cursor-pointer transition-[background-color,color] duration-[var(--duration-fast)] ease-[var(--ease-out)] active:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
              >
                <LogOutIcon size={18} className="text-[var(--faint)]" />
                Sair
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
