'use client';

import Link from 'next/link';
import type { ComponentType } from 'react';

import {
  ChevronRightIcon,
  CreditCardIcon,
  HelpCircleIcon,
  RotateCcwIcon,
  ShieldIcon,
  SlidersIcon,
  UserIcon,
} from '@/components/ui/icons';

interface SettingsCard {
  href: string;
  label: string;
  description: string;
  Icon: ComponentType<{ size?: number; className?: string }>;
}

const CARDS: SettingsCard[] = [
  {
    href: '/preferences/conta',
    label: 'Minha conta',
    description: 'Dados pessoais, meta de especialidade, sessões ativas e avisos',
    Icon: UserIcon,
  },
  {
    href: '/preferences/plano',
    label: 'Meu plano',
    description: 'Assinatura, pagamentos, renovação e cancelamento',
    Icon: CreditCardIcon,
  },
  {
    href: '/preferences/estudo',
    label: 'Preferências de estudo',
    description: 'Tema claro/escuro, lembretes, ritmo diário e revisões',
    Icon: SlidersIcon,
  },
  {
    href: '/preferences/recomecar',
    label: 'Recomeçar do zero',
    description: 'Apagar seu progresso de questões, por área ou tudo de uma vez',
    Icon: RotateCcwIcon,
  },
  {
    href: '/suporte',
    label: 'Suporte e ajuda',
    description: 'Perguntas frequentes e falar com a equipe',
    Icon: HelpCircleIcon,
  },
  {
    href: '/preferences/denunciar',
    label: 'Denunciar uso indevido',
    description: 'Conta compartilhada, rateio ou conteúdo do Pulso circulando fora',
    Icon: ShieldIcon,
  },
];

export default function SettingsPage() {
  return (
    <div className="flex w-full max-w-[720px] flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-extrabold">Ajustes</h1>
        <p className="text-sm text-[var(--muted)]">
          Sua conta, seu plano e o seu jeito de estudar.
        </p>
      </div>
      <nav aria-label="Ajustes" className="flex flex-col gap-2.5">
        {CARDS.map(({ href, label, description, Icon }) => (
          <Link
            key={href}
            href={href}
            className="group flex items-center gap-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 transition-[border-color,transform,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:-translate-y-px hover:border-[var(--accent-border)] hover:shadow-[var(--shadow-1)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
          >
            <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <Icon size={21} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[0.9375rem] font-semibold text-[var(--text)]">
                {label}
              </span>
              <span className="mt-0.5 block text-[0.8125rem] leading-relaxed text-[var(--muted)]">
                {description}
              </span>
            </span>
            <ChevronRightIcon
              size={18}
              className="flex-none text-[var(--faint)] transition-transform duration-[var(--duration-fast)] group-hover:translate-x-0.5 group-hover:text-[var(--muted)]"
            />
          </Link>
        ))}
      </nav>
    </div>
  );
}
