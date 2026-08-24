'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { cn } from '@/components/ui/cn';
import {
  ChevronRightIcon,
  LibraryIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Toggle } from '@/components/ui/Toggle';
import { TreeView, type TreeNodeData } from '@/components/ui/TreeView';
import { apiGet, apiSend } from '@/lib/api-client';

type ReviewStatus = 'onTrack' | 'overdue' | 'mandatory';

interface SubjectView {
  subjectId: string;
  name: string;
  effectiveAccuracy: number;
  reviewCount: number;
  daysSinceReview: number | null;
  reviewStatus: ReviewStatus;
}

interface AreaView {
  areaId: string;
  name: string;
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
}

type StatusFilter = 'all' | ReviewStatus;

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'onTrack', label: 'Em dia' },
  { key: 'overdue', label: 'Atrasados' },
  { key: 'mandatory', label: 'Urgentes' },
];

const statusTone: Record<ReviewStatus, 'success' | 'warning' | 'danger'> = {
  onTrack: 'success',
  overdue: 'warning',
  mandatory: 'danger',
};
const statusLabel: Record<ReviewStatus, string> = {
  onTrack: 'Em dia',
  overdue: 'Atrasado',
  mandatory: 'Urgente',
};

/** Human-friendly "time since last review" line, in the app's own voice. */
function sinceLabel(days: number | null): string {
  if (days === null) return 'sem revisão';
  if (days === 0) return 'revisado hoje';
  if (days === 1) return 'há 1 dia';
  return `há ${days} dias`;
}

function toTree(node: CatalogNode): TreeNodeData {
  return {
    id: node.id,
    name: node.name,
    isSubject: node.isSubject,
    weight: node.weight,
    children: node.children.map(toTree),
  };
}

function filterTree(nodes: TreeNodeData[], query: string): TreeNodeData[] {
  if (!query) return nodes;
  const q = query.toLowerCase();
  const walk = (node: TreeNodeData): TreeNodeData | null => {
    const children = node.children.map(walk).filter((c): c is TreeNodeData => c !== null);
    if (node.name.toLowerCase().includes(q) || children.length > 0) {
      return { ...node, children };
    }
    return null;
  };
  return nodes.map(walk).filter((n): n is TreeNodeData => n !== null);
}

export default function CatalogPage() {
  // Primary view — the user's active subjects grouped by area, with review status.
  const [overview, setOverview] = useState<ProgressOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // "Explorar o catálogo completo" — full tree + custom subjects, behind a modal.
  const [nodes, setNodes] = useState<TreeNodeData[]>([]);
  const [active, setActive] = useState<Set<string>>(new Set());
  const [customSubjects, setCustomSubjects] = useState<CustomSubject[]>([]);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [treeQuery, setTreeQuery] = useState('');
  const [addingCustom, setAddingCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);
  const customInputRef = useRef<HTMLInputElement>(null);
  // When the active set changes inside the modal, the grouped view is stale.
  const dirtyRef = useRef(false);

  const reloadOverview = useCallback(async () => {
    const data = await apiGet<ProgressOverview>('/api/v1/progress');
    setOverview(data);
  }, []);

  useEffect(() => {
    async function load() {
      try {
        const [progress, catalog, activeSet, customs] = await Promise.all([
          apiGet<ProgressOverview>('/api/v1/progress'),
          apiGet<{ nodes: CatalogNode[] }>('/api/v1/catalog'),
          apiGet<{ subjects: { subjectId: string }[] }>('/api/v1/active-set').catch(() => ({
            subjects: [],
          })),
          apiGet<{ subjects: CustomSubject[] }>('/api/v1/custom-subjects').catch(() => ({
            subjects: [],
          })),
        ]);
        setOverview(progress);
        setNodes(catalog.nodes.map(toTree));
        setActive(new Set(activeSet.subjects.map((s) => s.subjectId)));
        setCustomSubjects(customs.subjects);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Falha ao carregar o catálogo');
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function toggle(subjectId: string, next: boolean) {
    dirtyRef.current = true;
    setActive((prev) => {
      const copy = new Set(prev);
      if (next) copy.add(subjectId);
      else copy.delete(subjectId);
      return copy;
    });
    try {
      await apiSend('/api/v1/active-set/mark', 'POST', { subject_id: subjectId, active: next });
    } catch {
      // Revert on failure.
      setActive((prev) => {
        const copy = new Set(prev);
        if (next) copy.delete(subjectId);
        else copy.add(subjectId);
        return copy;
      });
    }
  }

  async function createCustomSubject() {
    const name = customName.trim();
    if (!name) return;
    setSavingCustom(true);
    try {
      const result = await apiSend<{ subject: CustomSubject }>(
        '/api/v1/custom-subjects',
        'POST',
        { name },
      );
      const subject = result.subject;
      dirtyRef.current = true;
      setCustomSubjects((prev) => [...prev, subject]);
      setActive((prev) => new Set([...prev, subject.id]));
      await apiSend('/api/v1/active-set/mark', 'POST', { subject_id: subject.id, active: true });
      setCustomName('');
      setAddingCustom(false);
    } catch {
      // ignore – keep form open
    } finally {
      setSavingCustom(false);
    }
  }

  async function deleteCustomSubject(id: string) {
    dirtyRef.current = true;
    setCustomSubjects((prev) => prev.filter((s) => s.id !== id));
    setActive((prev) => {
      const copy = new Set(prev);
      copy.delete(id);
      return copy;
    });
    try {
      await apiSend(`/api/v1/custom-subjects/${id}`, 'DELETE');
    } catch {
      // ignore
    }
  }

  function closeExplore() {
    setExploreOpen(false);
    setTreeQuery('');
    setAddingCustom(false);
    setCustomName('');
    if (dirtyRef.current) {
      dirtyRef.current = false;
      void reloadOverview();
    }
  }

  const filteredTree = useMemo(() => filterTree(nodes, treeQuery), [nodes, treeQuery]);

  // Active custom subjects surface as their own group so they stay visible in
  // the cycle — the progress overview only tracks catalog subjects.
  const activeCustom = useMemo(
    () => customSubjects.filter((s) => active.has(s.id)),
    [customSubjects, active],
  );

  const totalActive = (overview?.totalActiveSubjects ?? 0) + activeCustom.length;

  // Apply the search + status filters to the grouped areas.
  const visibleAreas = useMemo(() => {
    if (!overview) return [];
    const q = query.trim().toLowerCase();
    return overview.areas
      .map((area) => ({
        ...area,
        subjects: area.subjects.filter(
          (s) =>
            (statusFilter === 'all' || s.reviewStatus === statusFilter) &&
            (!q || s.name.toLowerCase().includes(q)),
        ),
      }))
      .filter((area) => area.subjects.length > 0);
  }, [overview, query, statusFilter]);

  // Custom subjects have no review status, so they only show under "Todos".
  const showCustomGroup = useMemo(() => {
    if (statusFilter !== 'all' || activeCustom.length === 0) return false;
    const q = query.trim().toLowerCase();
    return !q || activeCustom.some((s) => s.name.toLowerCase().includes(q));
  }, [statusFilter, activeCustom, query]);

  const filteredCustom = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? activeCustom.filter((s) => s.name.toLowerCase().includes(q)) : activeCustom;
  }, [activeCustom, query]);

  const hasResults = visibleAreas.length > 0 || showCustomGroup;

  const exploreCallout = (
    <button
      type="button"
      onClick={() => setExploreOpen(true)}
      className="group flex w-full items-center gap-4 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-2)] p-[18px] text-left cursor-pointer transition-[background-color,border-color,transform,box-shadow] duration-[var(--duration-base)] ease-[var(--ease-out)] hover:-translate-y-[1px] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:shadow-[var(--shadow-1)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
    >
      <span className="grid h-11 w-11 flex-none place-items-center rounded-[11px] border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] transition-[color,border-color,transform] duration-[var(--duration-base)] group-hover:scale-105 group-hover:border-[var(--accent-border)] group-hover:text-[var(--accent-text)]">
        <LibraryIcon size={22} strokeWidth={1.9} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[0.9375rem] font-semibold">Explorar o catálogo completo</span>
        <span className="text-[0.8125rem] leading-snug text-[var(--muted)]">
          Navegue por todas as áreas e adicione assuntos personalizados ao seu ciclo — para quem
          quer ir além do plano padrão.
        </span>
      </span>
      <span className="inline-flex h-10 flex-none items-center gap-1.5 rounded-[9px] border border-[var(--border-strong)] bg-[var(--surface)] px-[18px] text-[0.8375rem] font-semibold transition-[border-color,color,gap] duration-[var(--duration-base)] group-hover:border-[var(--accent)] group-hover:text-[var(--accent-text)]">
        Explorar
        <ChevronRightIcon
          size={16}
          className="text-[var(--muted)] transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)] group-hover:translate-x-[3px] group-hover:text-[var(--accent)]"
        />
      </span>
    </button>
  );

  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-5">
      {/* ===== Header ===== */}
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
          Os assuntos que já entram no seu ciclo de revisão espaçada.
        </p>
      </div>

      {error ? (
        <Card className="p-5 text-sm text-[var(--danger)]">{error}</Card>
      ) : loading ? (
        <div className="shimmer h-64 rounded-[var(--radius-lg)]" />
      ) : totalActive === 0 ? (
        <CatalogEmptyState onExplore={() => setExploreOpen(true)} />
      ) : (
        <>
          {/* ===== Search + status filters ===== */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[280px] flex-1">
              <Input
                type="search"
                placeholder="Buscar nos meus assuntos…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                leadingIcon={<SearchIcon size={18} />}
              />
            </div>
            <div
              role="tablist"
              aria-label="Filtrar por status"
              className="flex gap-0.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-[3px]"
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
                      'rounded-[7px] px-3.5 py-2 text-[0.8125rem] font-medium cursor-pointer',
                      'transition-[background-color,color,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-out)]',
                      'focus-visible:outline-none focus-visible:shadow-[var(--ring)]',
                      selected
                        ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)] shadow-[var(--shadow-1)]'
                        : 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
                    )}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ===== Grouped active subjects ===== */}
          {hasResults ? (
            <div className="stagger-children grid items-start gap-4 md:grid-cols-2">
              {visibleAreas.map((area, i) => (
                <div key={area.areaId} style={{ ['--i' as string]: Math.min(i, 6) }}>
                  <Card className="overflow-hidden transition-shadow duration-[var(--duration-base)] hover:shadow-[var(--shadow-1)]">
                    <div className="flex items-center justify-between px-4 py-3.5">
                      <span className="text-[0.9375rem] font-bold">{area.name}</span>
                      <span className="tnum text-xs text-[var(--faint)]">
                        {area.subjectCount} assuntos
                      </span>
                    </div>
                    {area.subjects.map((subject) => (
                      <div
                        key={subject.subjectId}
                        className="flex items-center gap-3 border-t border-[var(--border)] px-4 py-3 transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-2)]"
                      >
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="truncate text-sm font-medium">{subject.name}</span>
                          <span className="tnum text-xs text-[var(--faint)]">
                            {Math.round(subject.effectiveAccuracy * 100)}% ·{' '}
                            {sinceLabel(subject.daysSinceReview)}
                          </span>
                        </span>
                        <Badge tone={statusTone[subject.reviewStatus]} className="flex-none">
                          {statusLabel[subject.reviewStatus]}
                        </Badge>
                      </div>
                    ))}
                  </Card>
                </div>
              ))}

              {showCustomGroup && (
                <div style={{ ['--i' as string]: Math.min(visibleAreas.length, 6) }}>
                  <Card className="overflow-hidden transition-shadow duration-[var(--duration-base)] hover:shadow-[var(--shadow-1)]">
                    <div className="flex items-center justify-between px-4 py-3.5">
                      <span className="text-[0.9375rem] font-bold">Meus assuntos</span>
                      <span className="tnum text-xs text-[var(--faint)]">
                        {activeCustom.length} assuntos
                      </span>
                    </div>
                    {filteredCustom.map((subject) => (
                      <div
                        key={subject.id}
                        className="flex items-center gap-3 border-t border-[var(--border)] px-4 py-3 transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-2)]"
                      >
                        <span className="truncate text-sm font-medium">{subject.name}</span>
                        <Badge tone="neutral" className="ml-auto flex-none">
                          Personalizado
                        </Badge>
                      </div>
                    ))}
                  </Card>
                </div>
              )}
            </div>
          ) : (
            <Card className="p-8 text-center text-sm text-[var(--muted)]">
              Nenhum assunto corresponde à busca.
            </Card>
          )}

          {/* ===== Secondary: explore full catalog ===== */}
          {exploreCallout}
        </>
      )}

      {/* ===== Explore modal: full tree + custom subjects ===== */}
      <Modal open={exploreOpen} onClose={closeExplore} title="Explorar o catálogo">
        <div className="flex flex-col gap-5">
          {/* Custom subjects */}
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[0.8125rem] font-bold uppercase tracking-wide text-[var(--faint)]">
                Meus assuntos
              </span>
              <button
                type="button"
                onClick={() => {
                  setAddingCustom(true);
                  setTimeout(() => customInputRef.current?.focus(), 50);
                }}
                className="group inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-[var(--accent-text)] cursor-pointer transition-colors duration-[var(--duration-fast)] hover:text-[var(--accent)] focus-visible:outline-none focus-visible:text-[var(--accent)]"
              >
                <PlusIcon
                  size={15}
                  className="transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)] group-hover:rotate-90"
                />{' '}
                Adicionar
              </button>
            </div>

            {customSubjects.length > 0 || addingCustom ? (
              <Card className="overflow-hidden">
                {addingCustom && (
                  <div className="rise-sm flex items-center gap-2.5 border-b border-[var(--border)] bg-[var(--accent-soft)] px-4 py-3">
                    <Input
                      ref={customInputRef}
                      type="text"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void createCustomSubject();
                        if (e.key === 'Escape') {
                          setAddingCustom(false);
                          setCustomName('');
                        }
                      }}
                      placeholder="Nome do assunto"
                      className="h-[38px] flex-1 text-[0.8125rem]"
                    />
                    <Button
                      size="sm"
                      disabled={savingCustom || !customName.trim()}
                      onClick={() => void createCustomSubject()}
                    >
                      {savingCustom ? '…' : 'Salvar'}
                    </Button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingCustom(false);
                        setCustomName('');
                      }}
                      className="text-[0.8125rem] font-medium text-[var(--muted)] cursor-pointer transition-colors duration-[var(--duration-fast)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:text-[var(--text)]"
                    >
                      Cancelar
                    </button>
                  </div>
                )}

                {customSubjects.map((subject, i) => (
                  <div
                    key={subject.id}
                    className={cn(
                      'flex items-center gap-3 px-4 py-3.5 transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-2)]',
                      i > 0 && 'border-t border-[var(--border)]',
                    )}
                  >
                    <span className="flex-1 text-sm font-medium">{subject.name}</span>
                    <Toggle
                      checked={active.has(subject.id)}
                      onCheckedChange={(next) => toggle(subject.id, next)}
                      label={`Ativar ${subject.name}`}
                    />
                    <button
                      type="button"
                      onClick={() => void deleteCustomSubject(subject.id)}
                      className="grid h-8 w-8 place-items-center rounded-full text-[var(--faint)] cursor-pointer transition-[background-color,color,transform] duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:scale-105 hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] focus-visible:outline-none focus-visible:shadow-[var(--ring-danger)]"
                      aria-label={`Excluir ${subject.name}`}
                    >
                      <TrashIcon size={17} />
                    </button>
                  </div>
                ))}
              </Card>
            ) : (
              <p className="text-[0.8125rem] text-[var(--faint)]">
                Nenhum assunto personalizado ainda.
              </p>
            )}
          </section>

          {/* Full catalog tree */}
          <section className="flex flex-col gap-2.5">
            <span className="text-[0.8125rem] font-bold uppercase tracking-wide text-[var(--faint)]">
              Catálogo completo
            </span>
            <Input
              type="search"
              placeholder="Buscar assuntos…"
              value={treeQuery}
              onChange={(e) => setTreeQuery(e.target.value)}
              leadingIcon={<SearchIcon size={18} />}
            />
            {filteredTree.length === 0 ? (
              <Card className="p-6 text-center text-sm text-[var(--muted)]">
                {nodes.length === 0
                  ? 'Nenhum catálogo publicado ainda.'
                  : 'Nenhum assunto encontrado.'}
              </Card>
            ) : (
              <Card className="overflow-hidden">
                <TreeView
                  nodes={filteredTree}
                  activeIds={active}
                  onToggle={toggle}
                  forceExpand={treeQuery.length > 0}
                />
              </Card>
            )}
          </section>
        </div>
      </Modal>
    </div>
  );
}

function CatalogEmptyState({ onExplore }: { onExplore: () => void }) {
  return (
    <div className="rise flex items-center justify-center px-6 py-10">
      <div className="flex max-w-[440px] flex-col items-center gap-4 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-[22px] border border-[var(--accent-border)] bg-[var(--accent-soft)]">
          <LibraryIcon size={40} strokeWidth={1.8} className="text-[var(--accent)]" />
        </span>
        <div className="flex flex-col gap-2">
          <h2 className="text-[1.375rem] font-bold tracking-[-0.02em]">
            Seu catálogo está vazio
          </h2>
          <p className="text-[0.9375rem] leading-relaxed text-[var(--muted)]">
            Explore as áreas do catálogo e escolha os assuntos que entram no seu ciclo de revisão
            espaçada. Você pode adicionar assuntos personalizados também.
          </p>
        </div>
        <Button size="lg" onClick={onExplore} className="mt-1">
          <LibraryIcon size={18} /> Explorar o catálogo
        </Button>
      </div>
    </div>
  );
}
