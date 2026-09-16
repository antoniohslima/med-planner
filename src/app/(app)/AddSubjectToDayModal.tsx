'use client';

import { useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/components/ui/cn';
import { PlusIcon, SearchIcon } from '@/components/ui/icons';
import { ApiClientError, apiGet, apiSend } from '@/lib/api-client';

interface SubjectView {
  subjectId: string;
  name: string;
  path: string;
}

interface AreaView {
  areaId: string;
  name: string;
  subjects: SubjectView[];
}

interface ProgressOverview {
  areas: AreaView[];
}

interface CustomSubject {
  id: string;
  name: string;
}

export interface AddSubjectToDayModalProps {
  open: boolean;
  onClose: () => void;
  /** Subject ids already in today's plan — hidden from the picker. */
  excludedSubjectIds: Set<string>;
  onAdded: () => void | Promise<void>;
}

export function AddSubjectToDayModal({
  open,
  onClose,
  excludedSubjectIds,
  onAdded,
}: AddSubjectToDayModalProps) {
  const [loading, setLoading] = useState(false);
  const [candidates, setCandidates] = useState<SubjectView[]>([]);
  const [query, setQuery] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      if (cancelled) return;
      setError(null);
      setQuery('');
      setLoading(true);
      try {
        const [progress, customs] = await Promise.all([
          apiGet<ProgressOverview>('/api/v1/progress'),
          apiGet<{ subjects: CustomSubject[] }>('/api/v1/custom-subjects').catch(() => ({
            subjects: [],
          })),
        ]);
        if (cancelled) return;
        const catalog = progress.areas.flatMap((area) =>
          area.subjects.map<SubjectView>((subject) => ({
            subjectId: subject.subjectId,
            name: subject.name,
            path: `${area.name} · ${subject.path}`.replace(/\s+·\s+$/u, ''),
          })),
        );
        const customList = customs.subjects.map<SubjectView>((subject) => ({
          subjectId: subject.id,
          name: subject.name,
          path: 'Personalizado',
        }));
        setCandidates([...catalog, ...customList].sort((a, b) => a.name.localeCompare(b.name)));
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Não foi possível carregar os assuntos');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const available = candidates.filter((subject) => !excludedSubjectIds.has(subject.subjectId));
    if (!q) return available.slice(0, 80);
    return available
      .filter(
        (subject) =>
          subject.name.toLowerCase().includes(q) || subject.path.toLowerCase().includes(q),
      )
      .slice(0, 80);
  }, [candidates, excludedSubjectIds, query]);

  async function add(subject: SubjectView) {
    setSavingId(subject.subjectId);
    setError(null);
    try {
      await apiSend('/api/v1/day/items', 'POST', { subject_id: subject.subjectId });
      await onAdded();
      onClose();
    } catch (e) {
      if (e instanceof ApiClientError) {
        setError(errorMessage(e.message));
      } else {
        setError('Não foi possível adicionar o assunto.');
      }
    } finally {
      setSavingId(null);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Adicionar assunto ao dia">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-[var(--muted)]">
          Registre um assunto que você estudou hoje. Ele entra no plano como 1 bloco (5 questões) e
          o acerto é salvo igual aos outros.
        </p>
        <Input
          type="search"
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar assunto…"
          leadingIcon={<SearchIcon size={16} />}
        />
        {error && (
          <p className="rounded-[var(--radius-md)] border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-sm text-[var(--danger)]">
            {error}
          </p>
        )}
        <div className="min-h-[220px]">
          {loading ? (
            <div className="shimmer h-40 w-full rounded-[var(--radius-md)]" />
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--muted)]">
              {candidates.length === 0
                ? 'Ative assuntos no catálogo para poder adicioná-los aqui.'
                : 'Nenhum assunto encontrado.'}
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {filtered.map((subject) => {
                const saving = savingId === subject.subjectId;
                return (
                  <li key={subject.subjectId}>
                    <button
                      type="button"
                      onClick={() => void add(subject)}
                      disabled={savingId !== null}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-[var(--radius-md)] border border-transparent px-3 py-2.5 text-left transition-colors',
                        'hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]',
                        'focus-visible:outline-none focus-visible:border-[var(--accent)] focus-visible:bg-[var(--accent-soft)]',
                        'disabled:cursor-wait disabled:opacity-60',
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-[var(--text)]">
                          {subject.name}
                        </span>
                        <span className="block truncate text-xs text-[var(--muted)]">
                          {subject.path}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)]">
                        {saving ? 'Adicionando…' : (
                          <>
                            <PlusIcon size={14} strokeWidth={3} /> Adicionar
                          </>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <Button variant="ghost" onClick={onClose}>
          Fechar
        </Button>
      </div>
    </Modal>
  );
}

function errorMessage(reason: string): string {
  if (reason.includes('already_in_plan')) return 'Esse assunto já está no plano de hoje.';
  if (reason.includes('subject_not_active')) return 'Ative o assunto no catálogo antes de adicioná-lo.';
  if (reason.includes('plan_not_open')) return 'Abra o plano de hoje primeiro.';
  return 'Não foi possível adicionar o assunto.';
}
