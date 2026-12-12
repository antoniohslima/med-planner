'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { ArrowLeftIcon } from '@/components/ui/icons';

export function SettingsHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Link
        href="/preferences"
        className="mb-1 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-[var(--muted)] transition-colors hover:text-[var(--text)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
      >
        <ArrowLeftIcon size={16} /> Ajustes
      </Link>
      <h1 className="font-display text-2xl font-extrabold">{title}</h1>
      <p className="text-sm text-[var(--muted)]">{subtitle}</p>
    </div>
  );
}

export function SettingsShell({ children }: { children: ReactNode }) {
  return <div className="flex w-full max-w-[720px] flex-col gap-5">{children}</div>;
}
