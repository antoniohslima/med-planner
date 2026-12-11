'use client';

import { useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { HeartIncidence } from '@/components/ui/HeartIncidence';
import {
  CheckIcon,
  HeartPulseIcon,
  SearchIcon,
  TargetIcon,
  XIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { apiGet, apiSend } from '@/lib/api-client';
import { INSTITUTIONS, type Institution } from '@/lib/institutions';
import { SPECIALTIES } from '@/lib/specialties';

interface SavedGoal {
  specialty: string | null;
  institutions: { state: string; name: string; sigla: string; board: string | null; process: string | null }[];
  boards: string[];
  examDate: string | null;
  configured: boolean;
}

const STATES = [...new Set(INSTITUTIONS.map((entry) => entry.state))].sort((a, b) =>
  a.localeCompare(b, 'pt-BR'),
);

export default function MetaPage() {
  const [specialty, setSpecialty] = useState('');
  const [examDate, setExamDate] = useState('');
  const [selected, setSelected] = useState<Institution[]>([]);
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [saved, setSaved] = useState<SavedGoal | null>(null);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<'loading' | 'idle' | 'saving' | 'saved' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await apiGet<{ goal: SavedGoal | null }>('/api/v1/goal');
        if (cancelled) return;
        if (data.goal?.configured) {
          setSaved(data.goal);
          setSpecialty(data.goal.specialty ?? '');
          setExamDate(data.goal.examDate ?? '');
          const restored = data.goal.institutions
            .map((entry) => INSTITUTIONS.find((item) => item.sigla === entry.sigla))
            .filter((entry): entry is Institution => entry !== undefined);
          setSelected(restored);
        }
      } catch {
        if (!cancelled) setStatus('idle');
        return;
      }
      if (!cancelled) setStatus('idle');
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    return INSTITUTIONS.filter((entry) => {
      if (stateFilter && entry.state !== stateFilter) return false;
      if (!text) return true;
      return (
        entry.name.toLowerCase().includes(text) ||
        entry.sigla.toLowerCase().includes(text)
      );
    });
  }, [query, stateFilter]);

  const selectedSiglas = new Set(selected.map((entry) => entry.sigla));
  const canConfigure = specialty.length > 0 && selected.length >= 1;
  const boards = [...new Set(selected.map((entry) => entry.board).filter((board): board is string => board !== null))];

  function toggleInstitution(entry: Institution) {
    if (selectedSiglas.has(entry.sigla)) {
      setSelected(selected.filter((item) => item.sigla !== entry.sigla));
      return;
    }
    if (selected.length >= 5) return;
    setSelected([...selected, entry]);
  }

  async function configure() {
    if (!canConfigure) return;
    setStatus('saving');
    try {
      const data = await apiSend<{ goal: SavedGoal }>('/api/v1/goal', 'POST', {
        specialty,
        institutions: selected.map((entry) => ({
          state: entry.state,
          name: entry.name,
          sigla: entry.sigla,
          board: entry.board,
          process: entry.process,
        })),
        exam_date: examDate ? examDate : null,
      });
      setSaved(data.goal);
      setEditing(false);
      setStatus('saved');
    } catch {
      setStatus('error');
    }
  }

  if (status === 'loading') {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <div className="h-8 w-56 animate-pulse rounded-[8px] bg-[var(--surface-2)]" />
        <div className="h-64 animate-pulse rounded-[var(--radius-lg)] bg-[var(--surface-2)]" />
      </div>
    );
  }

  if (saved && !editing) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <header className="flex flex-col gap-1.5">
          <h1 className="flex items-center gap-2 text-[1.375rem] font-bold tracking-[-0.02em]">
            <HeartPulseIcon size={24} className="text-[var(--accent)]" />
            Minha meta
          </h1>
          <p className="text-sm leading-relaxed text-[var(--muted)]">
            Seu Pulso está individualizado para a sua prova e as suas bancas.
          </p>
        </header>

        <Card className="flex flex-col gap-5 p-5">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[var(--accent-soft)]">
              <HeartPulseIcon size={24} className="heartbeat text-[var(--accent)]" />
            </span>
            <div>
              <p className="text-sm font-semibold">Incidência personalizada ativa</p>
              <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-[var(--muted)]">
                Os corações de incidência no catálogo e o seu plano do dia agora valem para as
                bancas dos locais que você escolheu. Onde uma banca ainda não tem dados
                publicados, vale a média do Brasil (nível geral do Guia), marcada como estimativa.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-4">
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">
              Especialidade
            </span>
            <span className="text-[0.9375rem] font-semibold">{saved.specialty}</span>
          </div>

          <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-4">
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">
              Seus 5 locais
            </span>
            <ol className="flex flex-col gap-2">
              {saved.institutions.map((entry, index) => (
                <li key={entry.sigla} className="flex items-center gap-3">
                  <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-[var(--accent-soft)] text-[0.8125rem] font-bold text-[var(--accent-text)]">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {entry.name} <span className="font-normal text-[var(--muted)]">· {entry.state}</span>
                    </p>
                    <p className="text-xs text-[var(--muted)]">
                      {entry.board ? `Banca ${entry.board}` : 'Banca em pesquisa'}
                      {entry.process ? ` · ${entry.process}` : ''}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-4">
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">
              Data da prova
            </span>
            <span className="text-[0.9375rem] font-semibold">
              {saved.examDate
                ? new Date(`${saved.examDate}T12:00:00`).toLocaleDateString('pt-BR', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })
                : 'Ainda não definida — toque em Alterar minha meta para informar'}
            </span>
          </div>

          <div className="flex items-center gap-3 border-t border-[var(--border)] pt-4">
            <HeartIncidence level={5} label="Exemplo: 5 corações — cai em quase toda prova" />
            <span className="text-xs leading-relaxed text-[var(--muted)]">
              Um assunto muito recorrente nas suas bancas aparece com 5 corações cheios.
            </span>
          </div>

          <Button variant="secondary" onClick={() => setEditing(true)}>
            Alterar minha meta
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <header className="flex flex-col gap-1.5">
        <h1 className="flex items-center gap-2 text-[1.375rem] font-bold tracking-[-0.02em]">
          <TargetIcon size={24} className="text-[var(--accent)]" />
          Minha meta
        </h1>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Primeiro a especialidade que você quer, depois os 5 locais onde você quer fazer
          residência. A incidência de cada assunto no seu Pulso passa a valer para as bancas
          desses locais.
        </p>
      </header>

      <Card className="flex flex-col gap-3 p-5">
        <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">
          Passo 1 · Especialidade
        </span>
        <label htmlFor="specialty" className="text-sm font-medium">
          Qual especialidade você quer fazer?
        </label>
        <select
          id="specialty"
          value={specialty}
          onChange={(e) => setSpecialty(e.target.value)}
          className="h-11 w-full cursor-pointer rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm outline-none transition-[border-color,box-shadow] duration-[var(--duration-fast)] hover:border-[var(--text)]/25 focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
        >
          <option value="">Escolha a especialidade…</option>
          {SPECIALTIES.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">
          Passo 2 · Seus 5 locais
        </span>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Escolha até 5 hospitais ou faculdades em todo o Brasil. Cada local mostra a banca
          que organiza a prova — onde a banca ainda está em pesquisa, a incidência usa a
          média do Brasil até os dados chegarem.
        </p>

        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 5 }, (_, index) => {
            const entry = selected[index];
            return (
              <span
                key={index}
                className={
                  entry
                    ? 'inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] py-1.5 pl-3 pr-1.5 text-[0.8125rem] font-semibold text-[var(--accent-text)]'
                    : 'inline-flex items-center gap-1.5 rounded-full border border-dashed border-[var(--border-strong)] px-3 py-1.5 text-[0.8125rem] font-medium text-[var(--faint)]'
                }
              >
                <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--surface)] text-[0.6875rem] font-bold text-[var(--accent-text)]">
                  {index + 1}
                </span>
                {entry ? entry.sigla : 'Vazio'}
                {entry && (
                  <button
                    type="button"
                    onClick={() => toggleInstitution(entry)}
                    aria-label={`Remover ${entry.sigla}`}
                    className="grid h-5 w-5 cursor-pointer place-items-center rounded-full text-[var(--accent-text)] hover:bg-[var(--surface)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
                  >
                    <XIcon size={13} strokeWidth={2.5} />
                  </button>
                )}
              </span>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <SearchIcon
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--faint)]"
            />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nome ou sigla…"
              className="pl-9"
              aria-label="Buscar instituição"
            />
          </div>
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            aria-label="Filtrar por estado"
            className="h-11 cursor-pointer rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm outline-none transition-[border-color,box-shadow] duration-[var(--duration-fast)] hover:border-[var(--text)]/25 focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
          >
            <option value="">Todos os estados</option>
            {STATES.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        </div>

        <div className="flex max-h-[320px] flex-col overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)]">
          {filtered.length === 0 && (
            <p className="px-4 py-6 text-center text-sm text-[var(--muted)]">
              Nenhuma instituição encontrada.
            </p>
          )}
          {filtered.map((entry) => {
            const isSelected = selectedSiglas.has(entry.sigla);
            const disabled = !isSelected && selected.length >= 5;
            return (
              <button
                key={entry.sigla}
                type="button"
                disabled={disabled}
                onClick={() => toggleInstitution(entry)}
                className={
                  isSelected
                    ? 'flex w-full items-center gap-3 border-b border-[var(--border)] bg-[var(--accent-soft)] px-4 py-2.5 text-left last:border-b-0 cursor-pointer'
                    : 'flex w-full items-center gap-3 border-b border-[var(--border)] px-4 py-2.5 text-left last:border-b-0 cursor-pointer transition-colors hover:bg-[var(--surface-2)] disabled:cursor-not-allowed disabled:opacity-45'
                }
              >
                <span
                  className={
                    isSelected
                      ? 'grid h-6 w-6 flex-none place-items-center rounded-full bg-[var(--accent)] text-[0.6875rem] font-bold text-white'
                      : 'grid h-6 w-6 flex-none place-items-center rounded-full border border-[var(--border-strong)] text-[0.6875rem] font-bold text-[var(--muted)]'
                  }
                >
                  {isSelected ? <CheckIcon size={13} strokeWidth={3} /> : selected.indexOf(entry) + 1 || '·'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {entry.name} <span className="font-normal text-[var(--muted)]">· {entry.state}</span>
                  </span>
                  <span className="block text-xs text-[var(--muted)]">
                    {entry.board ? `Banca ${entry.board}` : 'Banca em pesquisa'}
                    {entry.process ? ` · ${entry.process}` : ''}
                  </span>
                </span>
                <span className="flex-none text-xs font-semibold text-[var(--faint)]">
                  {entry.sigla}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-[var(--muted)]">
          {selected.length} de 5 locais escolhidos
          {boards.length > 0 ? ` · bancas: ${boards.join(', ')}` : ''}
        </p>
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">
          Passo 3 · Data da prova
        </span>
        <label htmlFor="exam-date" className="text-sm font-medium">
          Quando é a sua prova?
        </label>
        <input
          id="exam-date"
          type="date"
          value={examDate}
          onChange={(e) => setExamDate(e.target.value)}
          className="h-11 w-full max-w-[240px] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
        />
        <p className="text-xs leading-relaxed text-[var(--muted)]">
          Com a data, o Pulso mostra quantos dias faltam e a sua cobertura dos assuntos de
          alta incidência das suas bancas. Pode deixar em branco por enquanto.
        </p>
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">
          Passo 4 · Individualizar o Pulso
        </span>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Ao configurar, os níveis de incidência passam a refletir as provas das bancas que
          você escolheu. Assuntos sem evidência publicada na sua banca continuam usando o
          nível geral do Guia de Incidência, como estimativa.
        </p>
        <Button size="lg" disabled={!canConfigure || status === 'saving'} onClick={configure}>
          <HeartPulseIcon size={18} />
          {status === 'saving' ? 'Configurando…' : 'Configurar os meus níveis de incidência'}
        </Button>
        {!canConfigure && (
          <p className="text-xs text-[var(--muted)]">
            Escolha a especialidade e pelo menos 1 local para configurar.
          </p>
        )}
        {status === 'error' && (
          <p className="text-sm text-[var(--danger)]">
            Não foi possível salvar sua meta. Tente de novo.
          </p>
        )}
      </Card>
    </div>
  );
}
