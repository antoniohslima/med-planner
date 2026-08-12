'use client';

import { useState } from 'react';

import { cn } from './cn';
import { ChevronRightIcon, CheckIcon } from './icons';

export interface TreeNodeData {
  id: string;
  name: string;
  isSubject: boolean;
  weight?: number | null;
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
          className="flex w-full items-center gap-3 py-2 pr-3 text-left text-sm transition-colors hover:bg-[var(--surface-2)]"
          style={pad}
          aria-pressed={checked}
        >
          <span
            className={cn(
              'grid h-5 w-5 flex-none place-items-center rounded-[6px] border transition-colors',
              checked
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'border-[var(--border-strong)] bg-[var(--surface)] text-transparent',
            )}
          >
            <CheckIcon size={14} />
          </span>
          <span className={cn('flex-1', checked ? 'text-[var(--text)]' : 'text-[var(--muted)]')}>
            {node.name}
          </span>
          {typeof node.weight === 'number' && (
            <span className="tnum flex-none text-xs text-[var(--faint)]">w{node.weight}</span>
          )}
        </button>
      </li>
    );
  }

  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 py-2 pr-3 text-left transition-colors hover:bg-[var(--surface-2)]"
        style={pad}
        aria-expanded={expanded}
      >
        <ChevronRightIcon
          size={16}
          className={cn(
            'flex-none text-[var(--faint)] transition-transform duration-200',
            expanded && 'rotate-90',
          )}
        />
        <span className="flex-1 text-sm font-medium text-[var(--text)]">{node.name}</span>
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
