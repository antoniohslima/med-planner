'use client';

import { useState } from 'react';

import { cn } from './cn';
import { ChevronRightIcon } from './icons';
import { Toggle } from './Toggle';
import { IMPORTANCE_LABEL, importanceTier } from '@/lib/importance';

export interface TreeNodeData {
  id: string;
  name: string;
  isSubject: boolean;
  weight?: number | null;
  incidence?: number | null;
  children: TreeNodeData[];
}

interface TreeViewProps {
  nodes: TreeNodeData[];
  activeIds: Set<string>;
  onToggle: (subjectId: string, next: boolean) => void;
  /** When true, every branch renders expanded (used while searching). */
  forceExpand?: boolean;
}

function subjectCount(node: TreeNodeData): number {
  if (node.isSubject) return 1;
  return node.children.reduce((sum, child) => sum + subjectCount(child), 0);
}

function Row({
  node,
  depth,
  activeIds,
  onToggle,
  forceExpand,
}: {
  node: TreeNodeData;
  depth: number;
  activeIds: Set<string>;
  onToggle: TreeViewProps['onToggle'];
  forceExpand: boolean;
}) {
  const [open, setOpen] = useState(depth === 0);
  const expanded = forceExpand || open;
  const pad = { paddingLeft: `${depth * 1.15 + 0.75}rem` };

  if (node.isSubject) {
    const checked = activeIds.has(node.id);
    return (
      <li>
        <button
          type="button"
          onClick={() => onToggle(node.id, !checked)}
          className={cn(
            'flex w-full items-center gap-3 py-2.5 pr-4 text-left text-sm cursor-pointer',
            'transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)]',
            'hover:bg-[var(--surface-2)]',
            'focus-visible:outline-none focus-visible:bg-[var(--accent-soft)]',
            depth > 0 && 'border-l-[3px] border-[var(--accent-soft)]',
          )}
          style={pad}
          role="switch"
          aria-checked={checked}
        >
          <span
            className={cn(
              'flex-1 transition-colors duration-[var(--duration-fast)]',
              checked ? 'text-[var(--text)]' : 'text-[var(--muted)]',
            )}
          >
            {node.name}
          </span>
          {typeof node.incidence === 'number' && (
            <span className="flex-none text-xs text-[var(--faint)]">
              {IMPORTANCE_LABEL[importanceTier(node.incidence)]}
            </span>
          )}
          <Toggle
            checked={checked}
            size="md"
            tabIndex={-1}
            onClick={(e) => e.preventDefault()}
          />
        </button>
      </li>
    );
  }

  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2.5 bg-[var(--surface-2)] py-3 pr-4 text-left cursor-pointer transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:bg-[var(--accent-soft)]/60"
        style={pad}
        aria-expanded={expanded}
      >
        <ChevronRightIcon
          size={16}
          className={cn(
            'flex-none text-[var(--muted)] transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)]',
            expanded && 'rotate-90',
          )}
        />
        <span className="flex-1 text-sm font-semibold text-[var(--text)]">{node.name}</span>
        <span className="tnum flex-none text-xs text-[var(--faint)]">{subjectCount(node)}</span>
      </button>
      {expanded && node.children.length > 0 && (
        <ul>
          {node.children.map((child) => (
            <Row
              key={child.id}
              node={child}
              depth={depth + 1}
              activeIds={activeIds}
              onToggle={onToggle}
              forceExpand={forceExpand}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function TreeView({ nodes, activeIds, onToggle, forceExpand = false }: TreeViewProps) {
  return (
    <ul className="divide-y divide-[var(--border)]">
      {nodes.map((node) => (
        <Row
          key={node.id}
          node={node}
          depth={0}
          activeIds={activeIds}
          onToggle={onToggle}
          forceExpand={forceExpand}
        />
      ))}
    </ul>
  );
}
