'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { cn } from '@/components/ui/cn';
import { PlusIcon, SearchIcon, TrashIcon } from '@/components/ui/icons';
import { TreeView, type TreeNodeData } from '@/components/ui/TreeView';
import { apiGet, apiSend } from '@/lib/api-client';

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

function Toggle({ checked }: { checked: boolean }) {
  return (
    <span
      className={cn(
        'relative inline-flex h-6 w-10 flex-none items-center rounded-full p-[3px] transition-colors',
        checked ? 'justify-end bg-[var(--accent)]' : 'justify-start bg-[var(--border-strong)]',
      )}
    >
      <span className="h-[18px] w-[18px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.2)]" />
    </span>
  );
}

export default function CatalogPage() {
  const [nodes, setNodes] = useState<TreeNodeData[]>([]);
  const [active, setActive] = useState<Set<string>>(new Set());
  const [customSubjects, setCustomSubjects] = useState<CustomSubject[]>([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [addingCustom, setAddingCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);
  const customInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    async function load() {
      try {
        const [catalog, activeSet, customs] = await Promise.all([
          apiGet<{ version: number | null; nodes: CatalogNode[] }>('/api/v1/catalog'),
          apiGet<{ subjects: { subjectId: string }[] }>('/api/v1/active-set').catch(() => ({
            subjects: [],
          })),
          apiGet<{ subjects: CustomSubject[] }>('/api/v1/custom-subjects').catch(() => ({
            subjects: [],
          })),
        ]);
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

  async function createCustomSubject() {
    const name = customName.trim();
    if (!name) return;
    setSavingCustom(true);
    try {
      const result = await apiSend<{ subject: CustomSubject }>('/api/v1/custom-subjects', 'POST', { name });
      const subject = result.subject;
      setCustomSubjects((prev) => [...prev, subject]);
      // Activate it right away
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

  const filtered = useMemo(() => filterTree(nodes, query), [nodes, query]);

  async function toggle(subjectId: string, next: boolean) {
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

  const totalActive = active.size;

  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold tracking-[-0.02em]">Catálogo</h1>
        <Badge tone="accent">{totalActive} ativos</Badge>
      </div>

      <div className="grid items-start gap-6 md:grid-cols-2">
        {/* ===== Meus assuntos ===== */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[0.9375rem] font-bold">Meus assuntos</span>
            <button
              type="button"
              onClick={() => {
                setAddingCustom(true);
                setTimeout(() => customInputRef.current?.focus(), 50);
              }}
              className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-[var(--accent-text)] transition-colors hover:text-[var(--accent)]"
            >
              <PlusIcon size={15} /> Adicionar
            </button>
          </div>

          {customSubjects.length > 0 || addingCustom ? (
            <Card className="overflow-hidden">
              {addingCustom && (
                <div className="flex items-center gap-2.5 border-b border-[var(--border)] bg-[var(--accent-soft)] px-4 py-3">
                  <input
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
                    className="h-[38px] flex-1 rounded-[9px] border border-[var(--accent)] bg-[var(--surface)] px-3 text-[0.8125rem] outline-none placeholder:text-[var(--faint)]"
                  />
                  <Button size="sm" disabled={savingCustom || !customName.trim()} onClick={() => void createCustomSubject()}>
                    {savingCustom ? '…' : 'Salvar'}
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingCustom(false);
                      setCustomName('');
                    }}
                    className="text-[0.8125rem] font-medium text-[var(--muted)] hover:text-[var(--text)]"
                  >
                    Cancelar
                  </button>
                </div>
              )}

              {customSubjects.map((subject, i) => (
                <div
                  key={subject.id}
                  className={cn(
                    'flex items-center gap-3 px-4 py-3.5',
                    i > 0 && 'border-t border-[var(--border)]',
                  )}
                >
                  <span className="flex-1 text-sm font-medium">{subject.name}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={active.has(subject.id)}
                    onClick={() => toggle(subject.id, !active.has(subject.id))}
                    aria-label={`Ativar ${subject.name}`}
                  >
                    <Toggle checked={active.has(subject.id)} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteCustomSubject(subject.id)}
                    className="text-[var(--faint)] transition-colors hover:text-[var(--danger)]"
                    aria-label={`Excluir ${subject.name}`}
                  >
                    <TrashIcon size={17} />
                  </button>
                </div>
              ))}
            </Card>
          ) : (
            <p className="text-[0.8125rem] text-[var(--faint)]">Nenhum assunto adicionado ainda.</p>
          )}
        </div>

        {/* ===== Search + tree ===== */}
        <div className="flex flex-col gap-3">
          <div className="relative">
            <SearchIcon
              size={18}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--faint)]"
            />
            <input
              type="search"
              placeholder="Buscar assuntos…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] pl-11 pr-3 text-sm outline-none placeholder:text-[var(--faint)] focus:border-[var(--accent)]"
            />
          </div>

          {error ? (
            <Card className="p-5 text-sm text-[var(--danger)]">{error}</Card>
          ) : loading ? (
            <div className="h-64 animate-pulse rounded-[var(--radius-lg)] bg-[var(--surface-2)]" />
          ) : filtered.length === 0 ? (
            <Card className="p-8 text-center text-sm text-[var(--muted)]">
              {nodes.length === 0 ? 'Nenhum catálogo publicado ainda.' : 'Nenhum assunto encontrado.'}
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <TreeView nodes={filtered} activeIds={active} onToggle={toggle} forceExpand={query.length > 0} />
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
