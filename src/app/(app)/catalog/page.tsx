'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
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
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight">Catálogo</h1>
        <Badge tone="accent">{totalActive} ativos</Badge>
      </div>

      {/* Custom subjects section */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-medium text-[var(--muted)]">Meus assuntos</span>
          <button
            type="button"
            onClick={() => {
              setAddingCustom(true);
              setTimeout(() => customInputRef.current?.focus(), 50);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:text-[var(--accent)]"
          >
            <PlusIcon size={14} /> Adicionar
          </button>
        </div>

        {(customSubjects.length > 0 || addingCustom) && (
          <Card className="overflow-hidden divide-y divide-[var(--border)]">
            {customSubjects.map((subject) => (
              <div key={subject.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="text-sm">{subject.name}</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={active.has(subject.id)}
                    onClick={() => toggle(subject.id, !active.has(subject.id))}
                    className={`relative inline-flex h-5 w-9 flex-none cursor-pointer items-center rounded-full transition-colors ${
                      active.has(subject.id) ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        active.has(subject.id) ? 'translate-x-4' : 'translate-x-1'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteCustomSubject(subject.id)}
                    className="text-[var(--faint)] hover:text-[var(--danger)] transition-colors"
                    aria-label={`Excluir ${subject.name}`}
                  >
                    <TrashIcon size={15} />
                  </button>
                </div>
              </div>
            ))}

            {addingCustom && (
              <div className="flex items-center gap-2 px-4 py-3">
                <input
                  ref={customInputRef}
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void createCustomSubject();
                    if (e.key === 'Escape') { setAddingCustom(false); setCustomName(''); }
                  }}
                  placeholder="Nome do assunto"
                  className="h-8 flex-1 rounded-[--radius-sm] border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm outline-none placeholder:text-[var(--faint)] focus:border-[var(--accent)]"
                />
                <Button size="sm" disabled={savingCustom || !customName.trim()} onClick={() => void createCustomSubject()}>
                  {savingCustom ? '…' : 'Salvar'}
                </Button>
                <button
                  type="button"
                  onClick={() => { setAddingCustom(false); setCustomName(''); }}
                  className="text-xs text-[var(--muted)] hover:text-[var(--text)]"
                >
                  Cancelar
                </button>
              </div>
            )}
          </Card>
        )}

        {customSubjects.length === 0 && !addingCustom && (
          <p className="text-xs text-[var(--faint)]">Nenhum assunto adicionado ainda.</p>
        )}
      </div>

      <div className="relative">
        <SearchIcon
          size={18}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--faint)]"
        />
        <input
          type="search"
          placeholder="Buscar assuntos…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-11 w-full rounded-[--radius-md] border border-[var(--border-strong)] bg-[var(--surface)] pl-10 pr-3 text-sm outline-none placeholder:text-[var(--faint)] focus:border-[var(--accent)]"
        />
      </div>

      {error ? (
        <Card className="p-5 text-sm text-[var(--danger)]">{error}</Card>
      ) : loading ? (
        <div className="h-64 animate-pulse rounded-[--radius-lg] bg-[var(--surface-2)]" />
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
  );
}
