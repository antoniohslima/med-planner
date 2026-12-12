'use client';

import Link from 'next/link';

import { Card } from '@/components/ui/Card';
import { HeartPulseIcon } from '@/components/ui/icons';
import { PLAN } from '@/lib/plan';

import { SettingsHeader, SettingsShell } from '../SettingsChrome';

export default function PlanPage() {
  return (
    <SettingsShell>
      <SettingsHeader
        title="Meu plano"
        subtitle="Assinatura, pagamentos, renovação e cancelamento."
      />
      <Card className="flex flex-col items-start gap-4 p-6">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]">
          <HeartPulseIcon size={24} />
        </span>
        <div className="flex flex-col gap-1">
          <span className="w-fit rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--accent-text)]">
            Em preparação
          </span>
          <h2 className="font-display mt-2 text-xl font-extrabold">{PLAN.name}</h2>
          <p className="text-sm text-[var(--muted)]">
            Valor previsto: <strong className="text-[var(--text)]">{PLAN.priceLabel}{PLAN.pricePeriod}</strong>{' '}
            (a definir)
          </p>
        </div>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Ainda não estamos cobrando nada. Quando o plano abrir, é aqui que você vai ver sua
          assinatura, os pagamentos, a data de renovação e o botão de cancelar — sem letra
          miúda e sem precisar falar com ninguém para sair.
        </p>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Enquanto isso, seu acesso segue liberado para testar a plataforma. Dúvidas sobre o
          plano? Fala com a gente em{' '}
          <Link href="/suporte" className="font-medium text-[var(--accent-text)] underline">
            Suporte e ajuda
          </Link>
          .
        </p>
      </Card>
    </SettingsShell>
  );
}
