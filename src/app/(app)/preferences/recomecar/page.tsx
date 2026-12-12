'use client';

import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { AlertIcon, CheckIcon } from '@/components/ui/icons';
import { apiGet, apiSend } from '@/lib/api-client';

import { SettingsHeader, SettingsShell } from '../SettingsChrome';

interface CatalogNode {
  id: string;
  name: string;
}

interface ResetCounts {
  attempts: number;
  subjectProgress: number;
  reviewLogs: number;
  sessions: number;
  notes: number;
  highlights: number;
}

const CONFIRM_WORD = 'RECOMEÇAR';

export default function ResetProgressPage() {
  const [areas, setAreas] = useState<CatalogNode[]>([]);
  const [scope, setScope] = useState<'all' | 'area'>('all');
  const [areaId, setAreaId] = useState('');
  const [includeNotes, setIncludeNotes] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [status, setStatus] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [counts, setCounts] = useState<ResetCounts | null>(null);

  useEffect(() => {
    void apiGet<{ nodes: CatalogNode[] }>('/api/v1/catalog')
      .then((data) => {
        setAreas(data.nodes);
        if (data.nodes.length > 0) setAreaId(data.nodes[0].id);
      })
      .catch(() => setAreas([]));
  }, []);

  const ready =
    confirmText.trim().toUpperCase() === CONFIRM_WORD &&
    (scope === 'all' || areaId.length > 0) &&
    status !== 'working';

  async function reset() {
    setStatus('working');
    try {
      const result = await apiSend<{ counts: ResetCounts }>(
        '/api/v1/me/reset-progress',
        'POST',
        {
          scope,
          area_id: scope === 'area' ? areaId : null,
          include_notes: includeNotes,
          confirm_text: confirmText,
        },
      );
      setCounts(result.counts);
      setStatus('done');
      setConfirmText('');
    } catch {
      setStatus('error');
    }
  }

  return (
    <SettingsShell>
      <SettingsHeader
        title="Recomeçar do zero"
        subtitle="Apagar seu progresso de questões, por área ou tudo de uma vez."
      />

      <Card className="flex flex-col gap-3 border-[var(--danger-border)] bg-[var(--danger-soft)] p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--danger-text)]">
          <AlertIcon size={18} /> Antes de apertar qualquer botão
        </h2>
        <p className="text-sm leading-relaxed text-[var(--text)]">
          Aqui você apaga o histórico das suas questões: respostas, acertos, revisões
          agendadas e o progresso por assunto. É o botão de &ldquo;quero fingir que nunca
          estudei isso&rdquo; — útil depois de uma prova, perigoso num dia de cansaço.
        </p>
        <p className="text-sm leading-relaxed text-[var(--text)]">
          Não tem desfazer, não tem lixeira e a equipe não consegue recuperar. Se a vontade
          de apagar veio junto com sono, fome ou um simulado ruim, fecha esta aba, toma um
          café e volta amanhã. Se veio com calma e certeza, segue o jogo.
        </p>
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">O que apagar</legend>
          <label className="flex cursor-pointer items-start gap-3 rounded-[10px] border border-[var(--border-strong)] px-3.5 py-3 has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]">
            <input
              type="radio"
              name="scope"
              checked={scope === 'all'}
              onChange={() => setScope('all')}
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
            />
            <span className="flex flex-col">
              <span className="text-sm font-semibold">Tudo</span>
              <span className="text-xs leading-relaxed text-[var(--muted)]">
                Todas as áreas, sessões, sequência de dias e revisões. Como no primeiro dia.
              </span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-[10px] border border-[var(--border-strong)] px-3.5 py-3 has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]">
            <input
              type="radio"
              name="scope"
              checked={scope === 'area'}
              onChange={() => setScope('area')}
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
            />
            <span className="flex flex-col">
              <span className="text-sm font-semibold">Só uma grande área</span>
              <span className="text-xs leading-relaxed text-[var(--muted)]">
                Apaga as respostas e o progresso dos assuntos dessa área. O resto fica.
              </span>
            </span>
          </label>
          {scope === 'area' && (
            <select
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              aria-label="Grande área"
              className="h-11 w-full cursor-pointer rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
            >
              {areas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name}
                </option>
              ))}
            </select>
          )}
        </fieldset>

        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={includeNotes}
            onChange={(e) => setIncludeNotes(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
          />
          <span className="flex flex-col">
            <span className="text-sm font-semibold">
              Apagar também minhas anotações e marcações
            </span>
            <span className="text-xs leading-relaxed text-[var(--muted)]">
              Desmarcado, suas anotações pessoais e marca-textos ficam guardados. Marcado,
              vão embora junto com o progresso.
            </span>
          </span>
        </label>

        <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-4">
          <label htmlFor="confirm-text" className="text-sm font-semibold">
            Para confirmar, digite {CONFIRM_WORD}
          </label>
          <input
            id="confirm-text"
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            autoComplete="off"
            placeholder={CONFIRM_WORD}
            className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm uppercase outline-none focus:border-[var(--danger)] focus:shadow-[var(--ring-danger)]"
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="danger" onClick={reset} disabled={!ready}>
              {status === 'working' ? 'Apagando…' : 'Apagar meu progresso'}
            </Button>
            {status === 'error' && (
              <span className="text-sm text-[var(--danger-text)]">
                Não foi possível apagar. Confira a palavra de confirmação e tente de novo.
              </span>
            )}
          </div>
        </div>

        {status === 'done' && counts && (
          <p className="inline-flex items-start gap-1.5 text-sm font-medium text-[var(--success-text)]">
            <CheckIcon size={16} strokeWidth={3} className="mt-0.5 flex-none" />
            Pronto: {counts.attempts} respostas, {counts.subjectProgress} assuntos e{' '}
            {counts.reviewLogs} registros de revisão apagados
            {counts.sessions > 0 ? `, além de ${counts.sessions} sessões` : ''}
            {includeNotes ? `, ${counts.notes} anotações e ${counts.highlights} marcações` : ''}.
            Página em branco, ritmo novo.
          </p>
        )}
      </Card>
    </SettingsShell>
  );
}
