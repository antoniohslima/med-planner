'use client';

import { useEffect, useMemo, useState } from 'react';

import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { SearchIcon } from '@/components/ui/icons';
import { TreeView, type TreeNodeData } from '@/components/ui/TreeView';
import { apiGet, apiSend } from '@/lib/api-client';

interface CatalogNode {
  id: string;
  name: string;
  isSubject: boolean;
  weight: number | null;
  children: CatalogNode[];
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
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [catalog, activeSet] = await Promise.all([
          apiGet<{ version: number | null; nodes: CatalogNode[] }>('/api/v1/catalog'),
          apiGet<{ subjects: { subjectId: string }[] }>('/api/v1/active-set').catch(() => ({
            subjects: [],
          })),
        ]);
        setNodes(catalog.nodes.map(toTree));
        setActive(new Set(activeSet.subjects.map((s) => s.subjectId)));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load catalog');
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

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

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight">Catalog</h1>
        <Badge tone="accent">{active.size} active</Badge>
      </div>

      <div className="relative">
        <SearchIcon
          size={18}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--faint)]"
        />
        <input
          type="search"
          placeholder="Search subjects…"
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
          {nodes.length === 0 ? 'No catalog published yet.' : 'No subjects match your search.'}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <TreeView nodes={filtered} activeIds={active} onToggle={toggle} forceExpand={query.length > 0} />
        </Card>
      )}
    </div>
  );
}
