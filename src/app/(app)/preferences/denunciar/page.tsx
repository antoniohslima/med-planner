'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CheckIcon } from '@/components/ui/icons';
import { apiSend } from '@/lib/api-client';

import { SettingsHeader, SettingsShell } from '../SettingsChrome';

const CATEGORIES = [
  {
    id: 'conta_compartilhada',
    label: 'Conta compartilhada',
    description: 'A mesma conta do Pulso sendo usada por mais de uma pessoa.',
  },
  {
    id: 'rateio',
    label: 'Rateio de assinatura',
    description: 'Um grupo dividindo o valor de uma assinatura só.',
  },
  {
    id: 'conteudo_fora',
    label: 'Conteúdo circulando fora',
    description: 'Questões, comentários ou material do Pulso num grupo, site ou drive.',
  },
  {
    id: 'outro',
    label: 'Outro uso indevido',
    description: 'Qualquer outro jeito de usar o Pulso fora das regras.',
  },
] as const;

type CategoryId = (typeof CATEGORIES)[number]['id'];

export default function ReportAbusePage() {
  const [category, setCategory] = useState<CategoryId>('conta_compartilhada');
  const [description, setDescription] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const ready = description.trim().length >= 10 && status !== 'sending';

  async function submit() {
    setStatus('sending');
    try {
      await apiSend('/api/v1/me/abuse-reports', 'POST', {
        category,
        description: description.trim(),
        evidence_url: evidenceUrl.trim() ? evidenceUrl.trim() : null,
      });
      setStatus('sent');
      setDescription('');
      setEvidenceUrl('');
    } catch {
      setStatus('error');
    }
  }

  return (
    <SettingsShell>
      <SettingsHeader
        title="Denunciar uso indevido"
        subtitle="Conta compartilhada, rateio ou conteúdo do Pulso circulando fora."
      />

      <Card className="flex flex-col gap-4 p-5">
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Viu algo estranho? Conta pra gente. Sua denúncia vai direto para a equipe, sem
          aparecer para outros alunos, e ajuda a manter o preço justo para quem estuda
          direitinho.
        </p>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">O que você viu</legend>
          {CATEGORIES.map((option) => (
            <label
              key={option.id}
              className="flex cursor-pointer items-start gap-3 rounded-[10px] border border-[var(--border-strong)] px-3.5 py-3 has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]"
            >
              <input
                type="radio"
                name="category"
                checked={category === option.id}
                onChange={() => setCategory(option.id)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <span className="flex flex-col">
                <span className="text-sm font-semibold">{option.label}</span>
                <span className="text-xs leading-relaxed text-[var(--muted)]">
                  {option.description}
                </span>
              </span>
            </label>
          ))}
        </fieldset>

        <div className="flex flex-col gap-2">
          <label htmlFor="report-description" className="text-sm font-semibold">
            Conte o que aconteceu
          </label>
          <textarea
            id="report-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={5}
            maxLength={4000}
            placeholder="Onde você viu, quem estava oferecendo, qualquer detalhe que ajude a equipe a encontrar."
            className="w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2.5 text-sm leading-relaxed outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
          />
          <span className="text-xs text-[var(--faint)]">
            Mínimo de 10 caracteres. Não precisa se identificar além da sua conta.
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="report-evidence" className="text-sm font-semibold">
            Link da evidência <span className="font-normal text-[var(--muted)]">(opcional)</span>
          </label>
          <input
            id="report-evidence"
            type="url"
            value={evidenceUrl}
            onChange={(e) => setEvidenceUrl(e.target.value)}
            placeholder="https://…"
            className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={submit} disabled={!ready}>
            {status === 'sending' ? 'Enviando…' : 'Enviar denúncia'}
          </Button>
          {status === 'sent' && (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--success-text)]">
              <CheckIcon size={16} strokeWidth={3} /> Denúncia registrada. Obrigado por
              cuidar do Pulso com a gente.
            </span>
          )}
          {status === 'error' && (
            <span className="text-sm text-[var(--danger-text)]">
              Não foi possível enviar. Confira a descrição e o link, e tente de novo.
            </span>
          )}
        </div>
      </Card>
    </SettingsShell>
  );
}
