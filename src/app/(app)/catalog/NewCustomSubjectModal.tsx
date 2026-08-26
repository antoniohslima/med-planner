'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import {
  AlertCircleIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  InfoIcon,
  PlusIcon,
} from '@/components/ui/icons';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Toggle } from '@/components/ui/Toggle';
import { apiSend } from '@/lib/api-client';

export interface AreaOption {
  id: string;
  name: string;
  depth: number;
}

export interface CreatedCustomSubject {
  id: string;
  name: string;
  parentId: string;
  weight: number;
  incidence: number;
}

interface CatalogTreeNodeLike {
  id: string;
  name: string;
  isSubject: boolean;
  children: CatalogTreeNodeLike[];
}

/** Flatten the catalog tree into just the intermediate nodes (areas / subareas). */
export function flattenAreas(nodes: CatalogTreeNodeLike[], depth = 0): AreaOption[] {
  const out: AreaOption[] = [];
  for (const node of nodes) {
    if (!node.isSubject) out.push({ id: node.id, name: node.name, depth });
    out.push(...flattenAreas(node.children, depth + 1));
  }
  return out;
}

/** Ancestor names (root first) for the option at `optionId`. */
function ancestorNames(options: AreaOption[], optionId: string): string[] {
  const idx = options.findIndex((o) => o.id === optionId);
  if (idx < 0) return [];
  const chain: string[] = [];
  let expected = options[idx].depth;
  for (let i = idx - 1; i >= 0 && expected > 0; i--) {
    if (options[i].depth < expected) {
      chain.unshift(options[i].name);
      expected = options[i].depth;
    }
  }
  chain.push(options[idx].name);
  return chain;
}

interface Props {
  open: boolean;
  onClose: () => void;
  areas: AreaOption[];
  onCreated: (subject: CreatedCustomSubject, addToActiveSet: boolean) => void;
}

const WEIGHT_HINTS: Record<number, string> = {
  1: '1 · Revisar sempre — máxima prioridade nas revisões.',
  2: '2 · Revisar com frequência.',
  3: '3 · Frequência intermediária.',
  4: '4 · Revisar ocasionalmente.',
  5: '5 · Raro — só reaparece em intervalos longos.',
};

const MAX_NAME = 200;
const INCIDENCE_STEP = 0.1;

export function NewCustomSubjectModal(props: Props) {
  // Mount the form only while the modal is open so its state resets on each open.
  return props.open ? <NewCustomSubjectModalInner {...props} /> : null;
}

function NewCustomSubjectModalInner({ open, onClose, areas, onCreated }: Props) {
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [weight, setWeight] = useState(3);
  const [incidence, setIncidence] = useState('2.5');
  const [addToActiveSet, setAddToActiveSet] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [areaMenuOpen, setAreaMenuOpen] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const areaMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => nameRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!areaMenuOpen) return;
    function handle(e: MouseEvent) {
      if (areaMenuRef.current && !areaMenuRef.current.contains(e.target as Node)) {
        setAreaMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [areaMenuOpen]);

  const trimmedName = name.trim();
  const incidenceNumber = Number(incidence.replace(',', '.'));
  const incidenceValid =
    incidence.trim().length > 0 &&
    Number.isFinite(incidenceNumber) &&
    incidenceNumber >= 0 &&
    incidenceNumber <= 5;
  const nameValid = trimmedName.length > 0 && trimmedName.length <= MAX_NAME;
  const canSubmit =
    nameValid && parentId.length > 0 && weight >= 1 && weight <= 5 && incidenceValid && !saving;

  const areaOptions = useMemo(() => areas, [areas]);
  const areaBreadcrumb = useMemo(() => ancestorNames(areaOptions, parentId), [areaOptions, parentId]);

  async function handleSubmit() {
    if (!canSubmit) return;
    setSaving(true);
    setError(null);
    try {
      const result = await apiSend<{ subject: CreatedCustomSubject }>(
        '/api/v1/custom-subjects',
        'POST',
        {
          name: trimmedName,
          parentId,
          weight,
          incidence: incidenceNumber,
        },
      );
      onCreated(result.subject, addToActiveSet);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível criar o assunto');
    } finally {
      setSaving(false);
    }
  }

  function stepIncidence(delta: number) {
    const current = Number.isFinite(incidenceNumber) ? incidenceNumber : 0;
    const next = Math.min(5, Math.max(0, Number((current + delta).toFixed(1))));
    setIncidence(String(next));
  }

  function selectArea(id: string) {
    setParentId(id);
    setAreaMenuOpen(false);
  }

  const counterColor =
    trimmedName.length === 0
      ? 'text-[var(--faint)]'
      : trimmedName.length > MAX_NAME * 0.9
        ? 'text-[var(--danger)]'
        : 'text-[var(--muted)]';

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title="Novo assunto personalizado"
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <div className="flex flex-1 justify-end gap-2">
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={() => void handleSubmit()} disabled={!canSubmit}>
              {saving ? (
                <>
                  <SpinnerIcon /> Criando…
                </>
              ) : (
                <>
                  <PlusIcon size={16} strokeWidth={3} /> Criar assunto
                </>
              )}
            </Button>
          </div>
        </div>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
      >
        <p className="-mt-1 text-[0.8125rem] text-[var(--muted)]">
          Ele entra no motor de planejamento assim que você criar.
        </p>

        {/* Name */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="custom-name" className="text-[0.8125rem] font-semibold">
              Nome do assunto <span className="text-[var(--danger)]">*</span>
            </label>
            <span className={cn('tnum text-[0.7188rem] font-medium', counterColor)}>
              {trimmedName.length} / {MAX_NAME}
            </span>
          </div>
          <Input
            id="custom-name"
            ref={nameRef}
            type="text"
            value={name}
            maxLength={MAX_NAME}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            onBlur={() => setNameTouched(true)}
            placeholder="Ex.: Trombose venosa profunda"
            aria-invalid={error !== null || (nameTouched && !nameValid)}
            className={cn(
              error !== null &&
                'border-[var(--danger)] shadow-[0_0_0_3px_rgba(239,68,68,.12)] focus:border-[var(--danger)]',
            )}
          />
        </div>

        {/* Area (flattened tree) */}
        <div ref={areaMenuRef} className="flex flex-col gap-1.5">
          <label className="text-[0.8125rem] font-semibold">
            Área do catálogo <span className="text-[var(--danger)]">*</span>
          </label>
          <button
            type="button"
            onClick={() => setAreaMenuOpen((v) => !v)}
            aria-haspopup="listbox"
            aria-expanded={areaMenuOpen}
            className={cn(
              'flex h-11 cursor-pointer items-center justify-between rounded-[var(--radius-md)] border bg-[var(--surface)] px-3.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:shadow-[var(--ring)]',
              areaMenuOpen
                ? 'border-[var(--accent)]'
                : 'border-[var(--border-strong)] hover:border-[var(--accent)]',
              parentId ? 'text-[var(--text)]' : 'text-[var(--faint)]',
            )}
          >
            <span className="truncate">
              {parentId && areaBreadcrumb.length > 0
                ? areaBreadcrumb.join('  ›  ')
                : 'Selecione uma área…'}
            </span>
            <ChevronDownIcon
              size={18}
              className={cn(
                'text-[var(--muted)] transition-transform duration-[var(--duration-fast)]',
                areaMenuOpen && 'rotate-180',
              )}
            />
          </button>
          {areaMenuOpen && (
            <div
              role="listbox"
              className="flex max-h-[220px] flex-col overflow-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-[0_8px_24px_rgba(16,24,40,.12)]"
            >
              {areaOptions.length === 0 && (
                <span className="px-3 py-2 text-[0.8125rem] text-[var(--faint)]">
                  Nenhuma área disponível.
                </span>
              )}
              {areaOptions.map((area) => {
                const selected = parentId === area.id;
                return (
                  <button
                    key={area.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => selectArea(area.id)}
                    className={cn(
                      'flex items-center justify-between rounded-[7px] px-3 py-1.5 text-left text-[0.8438rem] transition-colors',
                      selected
                        ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                        : area.depth === 0
                          ? 'font-semibold text-[var(--text)] hover:bg-[var(--surface-2)]'
                          : 'text-[var(--muted)] hover:bg-[var(--surface-2)]',
                    )}
                    style={{ paddingLeft: 12 + area.depth * 16 }}
                  >
                    <span className="truncate">{area.name}</span>
                    {selected && <CheckMark />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Weight */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[0.8125rem] font-semibold">
              Peso <span className="text-[var(--danger)]">*</span>
            </span>
            <span className="text-[0.7188rem] text-[var(--faint)]">
              1 = revisar sempre · 5 = raramente
            </span>
          </div>
          <div className="flex gap-0.5 rounded-[var(--radius-md)] bg-[var(--canvas)] p-[3px]">
            {[1, 2, 3, 4, 5].map((w) => {
              const selected = weight === w;
              return (
                <button
                  key={w}
                  type="button"
                  onClick={() => setWeight(w)}
                  aria-pressed={selected}
                  className={cn(
                    'tnum flex h-[38px] flex-1 cursor-pointer items-center justify-center rounded-[8px] text-sm font-semibold transition-[background-color,color,box-shadow] duration-[var(--duration-fast)]',
                    selected
                      ? 'bg-[var(--surface)] text-[var(--accent-text)] shadow-[0_1px_3px_rgba(16,24,40,.12),inset_0_0_0_1.5px_var(--accent)]'
                      : 'bg-transparent text-[var(--muted)] hover:text-[var(--text)]',
                  )}
                >
                  {w}
                </button>
              );
            })}
          </div>
          <span className="flex items-center gap-1.5 text-[0.7813rem] text-[var(--muted)]">
            <InfoIcon size={14} className="text-[var(--faint)]" />
            {WEIGHT_HINTS[weight]}
          </span>
        </div>

        {/* Incidence */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="custom-incidence" className="text-[0.8125rem] font-semibold">
            Incidência em prova <span className="text-[var(--danger)]">*</span>
          </label>
          <div
            className={cn(
              'flex h-11 items-center gap-1 rounded-[var(--radius-md)] border bg-[var(--surface)] pl-3.5 pr-1.5',
              !incidenceValid
                ? 'border-[var(--danger)]'
                : 'border-[var(--border-strong)] focus-within:border-[var(--accent)]',
            )}
          >
            <input
              id="custom-incidence"
              type="text"
              inputMode="decimal"
              value={incidence}
              onChange={(e) => setIncidence(e.target.value)}
              className="tnum flex-1 bg-transparent text-sm font-semibold text-[var(--text)] outline-none placeholder:text-[var(--faint)]"
              placeholder="0"
            />
            <div className="flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => stepIncidence(INCIDENCE_STEP)}
                aria-label="Aumentar incidência"
                className="grid h-4 w-[26px] cursor-pointer place-items-center rounded-[5px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] transition-colors hover:text-[var(--text)]"
              >
                <ChevronUpIcon size={12} />
              </button>
              <button
                type="button"
                onClick={() => stepIncidence(-INCIDENCE_STEP)}
                aria-label="Diminuir incidência"
                className="grid h-4 w-[26px] cursor-pointer place-items-center rounded-[5px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] transition-colors hover:text-[var(--text)]"
              >
                <ChevronDownIcon size={12} />
              </button>
            </div>
          </div>
          <span className="text-[0.7188rem] text-[var(--faint)]">
            0 a 5 · quanto maior, mais o motor prioriza (decimal permitido).
          </span>
        </div>

        {/* Toggle */}
        <div className="flex items-center justify-between gap-3.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3">
          <div className="flex min-w-0 flex-col">
            <span className="text-[0.8438rem] font-semibold">Adicionar ao plano agora</span>
            <span className="text-xs leading-snug text-[var(--muted)]">
              O assunto entra nas próximas revisões automaticamente.
            </span>
          </div>
          <Toggle
            checked={addToActiveSet}
            onCheckedChange={setAddToActiveSet}
            label="Adicionar ao plano agora"
          />
        </div>

        {/* Error banner */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[#fecaca] bg-[var(--danger-soft)] px-3.5 py-3"
          >
            <AlertCircleIcon size={18} className="mt-[1px] flex-none text-[#b91c1c]" />
            <div className="flex flex-col gap-0.5">
              <span className="text-[0.8125rem] font-bold text-[#b91c1c]">
                Não foi possível criar o assunto
              </span>
              <span className="text-[0.7813rem] leading-snug text-[#991b1b]">{error}</span>
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}

function CheckMark() {
  return (
    <svg
      width={15}
      height={15}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="text-[var(--accent)]"
      aria-hidden="true"
    >
      <path d="M5 12l5 5 9-11" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      className="animate-spin"
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-6.2-8.55" />
    </svg>
  );
}
