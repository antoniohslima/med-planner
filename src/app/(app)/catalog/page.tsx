'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  NewCustomSubjectModal,
  flattenAreas,
  type AreaOption,
  type CreatedCustomSubject,
} from './NewCustomSubjectModal';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { cn } from '@/components/ui/cn';
import { HeartIncidence } from '@/components/ui/HeartIncidence';
import {
  ChevronDownIcon,
  HeartPulseIcon,
  InfoIcon,
  LibraryIcon,
  PlusIcon,
  SearchIcon,
  SlidersIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import Link from 'next/link';
import { apiGet, apiSend } from '@/lib/api-client';
import {
  IMPORTANCE_DESCRIPTION,
  IMPORTANCE_LABEL,
  IMPORTANCE_ORDER,
  heartsForTier,
  importanceTier,
  type ImportanceTier,
} from '@/lib/importance';

type ReviewStatus = 'new' | 'onTrack' | 'overdue' | 'mandatory';

interface SubjectView {
  subjectId: string;
  name: string;
  path: string;
  weight: number;
  incidence: number;
  incidenceSource?: 'board' | 'general';
  effectiveAccuracy: number;
  reviewCount: number;
  daysSinceReview: number | null;
  reviewStatus: ReviewStatus;
}

interface AreaView {
  areaId: string;
  name: string;
  rootName: string;
  subjectCount: number;
  subjects: SubjectView[];
}

interface ProgressOverview {
  areas: AreaView[];
  totalActiveSubjects: number;
}

interface CatalogNode {
  id: string;
  name: string;
  isSubject: boolean;
  weight: number | null;
  children: CatalogNode[];
}

interface CustomSubject {
  id: string;
  name: string;
  parentId?: string;
  weight?: number;
  incidence?: number;
}

type StatusFilter = 'all' | ReviewStatus;
type SortMode = 'priority' | 'name' | 'recent';

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'new', label: 'Nunca vistos' },
  { key: 'onTrack', label: 'Em dia' },
  { key: 'overdue', label: 'Atrasados' },
  { key: 'mandatory', label: 'Urgentes' },
];

const SORT_OPTIONS: { key: SortMode; label: string }[] = [
  { key: 'priority', label: 'Importância' },
  { key: 'recent', label: 'Última revisão' },
  { key: 'name', label: 'Nome (A-Z)' },
];

const statusTone: Record<ReviewStatus, 'neutral' | 'success' | 'warning' | 'danger'> = {
  new: 'neutral',
  onTrack: 'success',
  overdue: 'warning',
  mandatory: 'danger',
};
const statusLabel: Record<ReviewStatus, string> = {
  new: 'Nunca visto',
  onTrack: 'Em dia',
  overdue: 'Atrasado',
  mandatory: 'Urgente',
};

const AREA_DOT_COLORS = ['#16a34a', '#f59e0b', '#a855f7', '#3b82f6', '#ef4444', '#0ea5e9', '#ec4899'];
function areaDot(areaId: string): string {
  let h = 0;
  for (let i = 0; i < areaId.length; i++) h = (h * 31 + areaId.charCodeAt(i)) >>> 0;
  return AREA_DOT_COLORS[h % AREA_DOT_COLORS.length];
}

function sinceLabel(days: number | null): string {
  if (days === null) return 'sem revisão';
  if (days === 0) return 'hoje';
  if (days === 1) return 'há 1 dia';
  return `há ${days} dias`;
}

function sortSubjects<T extends SubjectView>(subjects: T[], mode: SortMode): T[] {
  const copy = [...subjects];
  switch (mode) {
    case 'priority':
      copy.sort((a, b) => {
        const orderA = IMPORTANCE_ORDER[importanceTier(a.incidence)];
        const orderB = IMPORTANCE_ORDER[importanceTier(b.incidence)];
        return orderB - orderA || a.name.localeCompare(b.name);
      });
      break;
    case 'recent':
      copy.sort((a, b) => {
        const da = a.daysSinceReview ?? Number.MAX_SAFE_INTEGER;
        const db = b.daysSinceReview ?? Number.MAX_SAFE_INTEGER;
        return db - da || a.name.localeCompare(b.name);
      });
      break;
    case 'name':
      copy.sort((a, b) => a.name.localeCompare(b.name));
      break;
  }
  return copy;
}

const CUSTOM_GROUP_ID = '__custom__';

export default function CatalogPage() {
  const [overview, setOverview] = useState<ProgressOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [sortMode, setSortMode] = useState<SortMode>('priority');
  const [sortOpen, setSortOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  // Areas + custom subjects still power the "new subject" form.
  const [nodes, setNodes] = useState<CatalogNode[]>([]);
  const [active, setActive] = useState<Set<string>>(new Set());
  const [customSubjects, setCustomSubjects] = useState<CustomSubject[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [goal, setGoal] = useState<{ specialty: string | null; boards: string[]; configured: boolean } | null>(null);
  const dirtyRef = useRef(false);

  const reloadOverview = useCallback(async () => {
    const data = await apiGet<ProgressOverview>('/api/v1/progress');
    setOverview(data);
    dirtyRef.current = false;
  }, []);

  useEffect(() => {
    async function load() {
      try {
        const [progress, catalog, activeSet, customs, savedGoal] = await Promise.all([
          apiGet<ProgressOverview>('/api/v1/progress'),
          apiGet<{ nodes: CatalogNode[] }>('/api/v1/catalog'),
          apiGet<{ subjects: { subjectId: string }[] }>('/api/v1/active-set').catch(() => ({
            subjects: [],
          })),
          apiGet<{ subjects: CustomSubject[] }>('/api/v1/custom-subjects').catch(() => ({
            subjects: [],
          })),
          apiGet<{ goal: { specialty: string | null; boards: string[]; configured: boolean } | null }>('/api/v1/goal').catch(() => ({ goal: null })),
        ]);
        setOverview(progress);
        setNodes(catalog.nodes);
        setActive(new Set(activeSet.subjects.map((s) => s.subjectId)));
        setCustomSubjects(customs.subjects);
        setGoal(savedGoal.goal);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Falha ao carregar o catálogo');
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function handleCustomCreated(subject: CreatedCustomSubject, addToActiveSet: boolean) {
    setCustomSubjects((prev) => [...prev, subject]);
    if (addToActiveSet) {
      setActive((prev) => new Set([...prev, subject.id]));
      try {
        await apiSend('/api/v1/active-set/mark', 'POST', {
          subject_id: subject.id,
          active: true,
        });
      } catch {
        // best-effort; the subject still exists
      }
    }
    void reloadOverview();
  }

  function toggleGroup(areaId: string) {
    setCollapsed((prev) => {
      const copy = new Set(prev);
      if (copy.has(areaId)) copy.delete(areaId);
      else copy.add(areaId);
      return copy;
    });
  }

  const areaOptions: AreaOption[] = useMemo(() => flattenAreas(nodes), [nodes]);

  const activeCustom = useMemo(
    () => customSubjects.filter((s) => active.has(s.id)),
    [customSubjects, active],
  );

  const totalActive = (overview?.totalActiveSubjects ?? 0) + activeCustom.length;

  const allAreas: AreaView[] = useMemo(() => {
    const areas: AreaView[] = overview?.areas.map((a) => ({ ...a })) ?? [];
    if (activeCustom.length > 0) {
      areas.push({
        areaId: CUSTOM_GROUP_ID,
        name: 'Meus assuntos',
        rootName: 'Meus assuntos',
        subjectCount: activeCustom.length,
        subjects: activeCustom.map((c) => ({
          subjectId: c.id,
          name: c.name,
          path: 'Personalizado',
          weight: c.weight ?? 3,
          incidence: c.incidence ?? 0,
          effectiveAccuracy: 0,
          reviewCount: 0,
          daysSinceReview: null,
          reviewStatus: 'new' as ReviewStatus,
        })),
      });
    }
    return areas;
  }, [overview, activeCustom]);

  const visibleAreas = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allAreas
      .filter((a) => areaFilter === 'all' || a.areaId === areaFilter)
      .map((area) => ({
        ...area,
        subjects: sortSubjects(
          area.subjects.filter((s) => {
            const statusOk =
              statusFilter === 'all' ||
              (area.areaId !== CUSTOM_GROUP_ID && s.reviewStatus === statusFilter);
            const nameOk = !q || s.name.toLowerCase().includes(q);
            return statusOk && nameOk;
          }),
          sortMode,
        ),
      }))
      .filter((area) => area.subjects.length > 0);
  }, [allAreas, query, statusFilter, areaFilter, sortMode]);

  const visibleTotal = useMemo(
    () => visibleAreas.reduce((sum, a) => sum + a.subjects.length, 0),
    [visibleAreas],
  );

  const hasResults = visibleAreas.length > 0;

  return (
    <div className="flex h-full w-full max-w-[1180px] min-h-0 flex-col gap-4">
      {/* ===== Header ===== */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-[-0.02em]">Catálogo</h1>
            {!loading && (
              <Badge tone="accent" className="tnum">
                {totalActive} ativos
              </Badge>
            )}
          </div>
          <p className="text-sm text-[var(--muted)]">
            Assuntos que entram no seu ciclo de revisão espaçada.
          </p>
        </div>
        {!loading && (
          <Button onClick={() => setCreateOpen(true)}>
            <PlusIcon size={16} strokeWidth={3} />
            Adicionar assunto personalizado
          </Button>
        )}
      </div>

      {error ? (
        <Card className="p-5 text-sm text-[var(--danger)]">{error}</Card>
      ) : loading ? (
        <div className="shimmer h-64 rounded-[var(--radius-lg)]" />
      ) : totalActive === 0 ? (
        <CatalogEmptyState onCreate={() => setCreateOpen(true)} />
      ) : (
        <>
          {goal?.configured ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-md)] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-2.5 text-[0.8125rem]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent-text)]">
                <HeartPulseIcon size={16} /> Incidência personalizada ativa
              </span>
              <span className="text-[var(--muted)]">
                Os corações valem para as suas bancas
                {goal.boards.length > 0 ? ` (${goal.boards.join(', ')})` : ''}
                {goal.specialty ? ` · ${goal.specialty}` : ''}. Sem dados de uma banca, vale a
                média do Brasil.
              </span>
              <Link
                href="/meta"
                className="font-semibold text-[var(--accent-text)] underline underline-offset-2 hover:text-[var(--accent)]"
              >
                Ver minha meta
              </Link>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-[0.8125rem]">
              <span className="text-[var(--muted)]">
                Os corações mostram a incidência geral no Brasil. Configure sua meta para ver a
                incidência das bancas que você vai prestar.
              </span>
              <Link
                href="/meta"
                className="font-semibold text-[var(--accent-text)] underline underline-offset-2 hover:text-[var(--accent)]"
              >
                Configurar minha meta
              </Link>
            </div>
          )}
          {/* ===== Search + status filters + sort ===== */}
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="min-w-[240px] flex-1">
                <Input
                  type="search"
                  placeholder={`Buscar em ${totalActive} assuntos…`}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  leadingIcon={<SearchIcon size={18} />}
                />
              </div>
              <div
                role="tablist"
                aria-label="Filtrar por status"
                className="flex h-10 items-center gap-0.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-[3px]"
              >
                {STATUS_FILTERS.map((f) => {
                  const selected = statusFilter === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setStatusFilter(f.key)}
                      className={cn(
                        'rounded-[7px] px-3 py-1.5 text-[0.78125rem] font-medium cursor-pointer',
                        'transition-[background-color,color] duration-[var(--duration-fast)] ease-[var(--ease-out)]',
                        'focus-visible:outline-none focus-visible:shadow-[var(--ring)]',
                        selected
                          ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                          : 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
                      )}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
              <SortDropdown
                mode={sortMode}
                open={sortOpen}
                onToggle={() => setSortOpen((v) => !v)}
                onClose={() => setSortOpen(false)}
                onSelect={(m) => {
                  setSortMode(m);
                  setSortOpen(false);
                }}
              />
            </div>

            {allAreas.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                <AreaChip
                  active={areaFilter === 'all'}
                  onClick={() => setAreaFilter('all')}
                  label="Todas"
                  count={totalActive}
                  dot={null}
                />
                {allAreas.map((a) => (
                  <AreaChip
                    key={a.areaId}
                    active={areaFilter === a.areaId}
                    onClick={() => setAreaFilter(a.areaId)}
                    label={a.name}
                    count={a.subjectCount}
                    dot={a.areaId === CUSTOM_GROUP_ID ? 'var(--muted)' : areaDot(a.areaId)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* ===== Grouped table (scrolls internally) ===== */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] shadow-[0_1px_2px_rgba(16,24,40,.05)]">
            {/* column header */}
            <div
              className="grid flex-none gap-4 border-b border-[var(--border)] bg-[var(--surface-2)] px-[18px] py-3 text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-[var(--faint)]"
              style={{ gridTemplateColumns: '1fr 140px 92px 88px' }}
            >
              <span>Assunto</span>
              <span className="flex items-center justify-center gap-1.5">
                Incidência
                <span
                  className="group relative inline-flex cursor-help"
                  tabIndex={0}
                  aria-label="O que significa incidência"
                >
                  <InfoIcon size={12} className="text-[var(--faint)]" />
                  <span className="pointer-events-none absolute left-1/2 top-5 z-10 w-[240px] -translate-x-1/2 rounded-[8px] bg-[#111827] p-2.5 text-[0.7188rem] font-medium normal-case leading-relaxed tracking-normal text-white opacity-0 shadow-[0_8px_24px_rgba(0,0,0,.25)] transition-opacity duration-100 group-hover:opacity-100 group-focus:opacity-100">
                    <span className="mb-1.5 block font-bold">Como cai em prova</span>
                    <span className="flex flex-col gap-0.5 text-white/85">
                      <span><b className="text-white">5 corações</b> · cai em quase toda prova</span>
                      <span><b className="text-white">4 corações</b> · recorrente nas bancas</span>
                      <span><b className="text-white">2 corações</b> · aparece às vezes</span>
                      <span><b className="text-white">1 coração</b> · raro em provas</span>
                      <span className="mt-1">Com a meta configurada, os corações valem para as suas bancas. Sem dados de uma banca, vale a média do Brasil.</span>
                    </span>
                  </span>
                </span>
              </span>
              <span className="text-center">Última rev.</span>
              <span className="text-right">Status</span>
            </div>

            {/* scrollable body */}
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
              {hasResults ? (
                visibleAreas.map((area) => {
                  const isCollapsed = collapsed.has(area.areaId);
                  return (
                    <div key={area.areaId}>
                      <button
                        type="button"
                        onClick={() => toggleGroup(area.areaId)}
                        className="flex w-full cursor-pointer items-center gap-2.5 border-t border-b border-[var(--border)] bg-[var(--surface-2)] px-[18px] py-2.5 text-left transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
                        aria-expanded={!isCollapsed}
                      >
                        <span
                          className="h-1.5 w-1.5 flex-none rounded-full"
                          style={{
                            background:
                              area.areaId === CUSTOM_GROUP_ID
                                ? 'var(--muted)'
                                : areaDot(area.areaId),
                          }}
                        />
                        <span className="text-[0.78125rem] font-bold uppercase tracking-[0.02em]">
                          {area.name}
                        </span>
                        <span className="tnum text-[0.7188rem] font-medium text-[var(--faint)]">
                          {area.subjects.length} de {area.subjectCount} assuntos
                        </span>
                        <span className="flex-1" />
                        <ChevronDownIcon
                          size={15}
                          className={cn(
                            'text-[var(--faint)] transition-transform duration-[var(--duration-fast)]',
                            isCollapsed && '-rotate-90',
                          )}
                        />
                      </button>

                      {!isCollapsed &&
                        area.subjects.map((subject) => (
                          <SubjectRow key={subject.subjectId} subject={subject} />
                        ))}
                    </div>
                  );
                })
              ) : (
                <div className="flex h-full items-center justify-center px-6 py-12 text-center text-sm text-[var(--muted)]">
                  Nenhum assunto corresponde aos filtros.
                </div>
              )}
            </div>

            {/* footer */}
            <div className="flex flex-none items-center justify-between border-t border-[var(--border)] bg-[var(--surface-2)] px-[18px] py-2.5">
              <span className="text-xs text-[var(--faint)]">
                {visibleTotal === totalActive
                  ? `Role para ver mais · ${totalActive} assuntos no total`
                  : `Mostrando ${visibleTotal} de ${totalActive} assuntos`}
              </span>
              <span className="text-[0.78125rem] font-semibold text-[var(--muted)]">
                Agrupado por grande área
              </span>
            </div>
          </div>
        </>
      )}

      <NewCustomSubjectModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        areas={areaOptions}
        onCreated={handleCustomCreated}
      />
    </div>
  );
}

function SubjectRow({ subject }: { subject: SubjectView }) {
  const tier: ImportanceTier = importanceTier(subject.incidence);
  const sourceLabel =
    subject.incidenceSource === 'board' ? 'para as suas bancas' : 'média do Brasil';
  return (
    <div
      className="grid items-center gap-4 border-t border-[var(--border)] px-[18px] py-2.5 transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-2)]"
      style={{ gridTemplateColumns: '1fr 140px 92px 88px' }}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-[0.84375rem] font-semibold">{subject.name}</span>
        {subject.path && (
          <span className="truncate text-[0.7188rem] text-[var(--faint)]">{subject.path}</span>
        )}
      </div>
      <div className="flex flex-col items-center gap-0.5">
        <HeartIncidence
          level={heartsForTier(tier)}
          label={`${IMPORTANCE_LABEL[tier]} — ${IMPORTANCE_DESCRIPTION[tier]} (${sourceLabel})`}
        />
        <span className="text-[0.6875rem] font-medium leading-none text-[var(--muted)]">
          {IMPORTANCE_LABEL[tier]} · {sourceLabel}
        </span>
      </div>
      <span className="tnum text-center text-xs text-[var(--muted)]">
        {sinceLabel(subject.daysSinceReview)}
      </span>
      <div className="flex justify-end">
        <Badge tone={statusTone[subject.reviewStatus]}>{statusLabel[subject.reviewStatus]}</Badge>
      </div>
    </div>
  );
}

function AreaChip({
  active,
  onClick,
  label,
  count,
  dot,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  dot: string | null;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex h-[30px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[0.78125rem] font-semibold',
        'transition-[background-color,border-color,color] duration-[var(--duration-fast)]',
        'focus-visible:outline-none focus-visible:shadow-[var(--ring)]',
        active
          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]',
      )}
    >
      {dot && (
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: active ? '#fff' : dot }} />
      )}
      <span>{label}</span>
      <span className="tnum text-[0.7188rem] font-medium opacity-70">{count}</span>
    </button>
  );
}

function SortDropdown({
  mode,
  open,
  onToggle,
  onClose,
  onSelect,
}: {
  mode: SortMode;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onSelect: (m: SortMode) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [open, onClose]);

  const current = SORT_OPTIONS.find((o) => o.key === mode) ?? SORT_OPTIONS[0];
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={onToggle}
        className="flex h-10 cursor-pointer items-center gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-3 text-[0.78125rem] font-medium text-[var(--muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <SlidersIcon size={14} className="text-[var(--faint)]" />
        <span>{current.label}</span>
        <ChevronDownIcon
          size={14}
          className={cn('text-[var(--faint)] transition-transform', open && 'rotate-180')}
        />
      </button>
      {open && (
        <div
          role="listbox"
          className="absolute right-0 top-[calc(100%+4px)] z-20 min-w-[200px] overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)] py-1 shadow-[0_8px_24px_rgba(16,24,40,.12)]"
        >
          {SORT_OPTIONS.map((o) => (
            <button
              key={o.key}
              type="button"
              role="option"
              aria-selected={mode === o.key}
              onClick={() => onSelect(o.key)}
              className={cn(
                'flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-[0.8125rem] transition-colors',
                mode === o.key
                  ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                  : 'text-[var(--text)] hover:bg-[var(--surface-2)]',
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CatalogEmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="flex flex-1 items-center justify-center px-6 py-10">
      <div className="flex max-w-[440px] flex-col items-center gap-4 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-[22px] border border-[var(--accent-border)] bg-[var(--accent-soft)]">
          <LibraryIcon size={40} strokeWidth={1.8} className="text-[var(--accent)]" />
        </span>
        <div className="flex flex-col gap-2">
          <h2 className="text-[1.375rem] font-bold tracking-[-0.02em]">
            Seu catálogo está vazio
          </h2>
          <p className="text-[0.9375rem] leading-relaxed text-[var(--muted)]">
            Adicione um assunto personalizado para começar seu ciclo de revisão espaçada.
          </p>
        </div>
        <Button size="lg" onClick={onCreate} className="mt-1">
          <PlusIcon size={18} strokeWidth={3} /> Adicionar assunto personalizado
        </Button>
      </div>
    </div>
  );
}
