'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { cn } from '@/components/ui/cn';
import {
  CheckCircleIcon,
  ClockIcon,
  FlameIcon,
  TargetIcon,
  UndoIcon,
} from '@/components/ui/icons';
import { ApiClientError, apiSend } from '@/lib/api-client';

interface PlanItem {
  id: string;
  subjectId: string;
  subjectName: string;
  blocks: number;
  status: 'pending' | 'done' | 'deferred' | 'discarded';
  effectiveAccuracy: number;
  daysSinceReview: number;
}

interface DayOpen {
  logicalDay: string;
  plan: { planId: string; items: PlanItem[]; totalBlocks: number; doneBlocks: number; complete: boolean };
  streak: { currentStreak: number; recordStreak: number; freezeStock: number };
}

const SCORES = [0, 1, 2, 3, 4, 5];

export default function DayPlanPage() {
  const router = useRouter();
  const [data, setData] = useState<DayOpen | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [didReview, setDidReview] = useState(false);

  const load = useCallback(async () => {
    try {
      const day = await apiSend<DayOpen>('/api/v1/day/open', 'POST');
      setData(day);
      setError(null);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.push('/login');
        return;
      }
      setError(e instanceof Error ? e.message : 'Algo deu errado');
    }
  }, [router]);

  useEffect(() => {
    async function run() {
      await load();
    }
    void run();
  }, [load]);

  async function register(item: PlanItem, correctCount: number) {
    setBusy(true);
    try {
      await apiSend('/api/v1/reviews', 'POST', {
        subject_id: item.subjectId,
        correct_count: correctCount,
        idempotency_key: crypto.randomUUID(),
      });
      setActiveId(null);
      setDidReview(true);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar a revisão');
    } finally {
      setBusy(false);
    }
  }

  async function itemAction(id: string, action: 'defer' | 'discard') {
    setBusy(true);
    try {
      await apiSend(`/api/v1/day/items/${id}/${action}`, 'POST');
      setActiveId(null);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    setBusy(true);
    try {
      await apiSend('/api/v1/reviews/last', 'DELETE');
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <Card className="p-6 text-sm text-[var(--danger)]">
        <p className="font-medium">Não foi possível carregar o plano de hoje.</p>
        <p className="mt-1 text-[var(--muted)]">{error}</p>
        <Button variant="secondary" size="sm" className="mt-4" onClick={() => void load()}>
          Tentar novamente
        </Button>
      </Card>
    );
  }

  if (!data) return <PlanSkeleton />;

  const { plan, streak, logicalDay } = data;
  const visible = plan.items.filter((item) => item.status !== 'discarded' && item.status !== 'deferred');
  const allDone = visible.length > 0 && visible.every((item) => item.status !== 'pending');

  return (
    <div className="space-y-5">
      <StreakHeader streak={streak} plan={plan} logicalDay={logicalDay} />

      {plan.items.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--muted)]">Blocos de hoje</h2>
            {didReview && (
              <button
                type="button"
                onClick={() => void undo()}
                disabled={busy}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)]"
              >
                <UndoIcon size={15} /> Desfazer
              </button>
            )}
          </div>

          <ul className="space-y-3">
            {visible.map((item) => (
              <PlanItemCard
                key={item.id}
                item={item}
                active={activeId === item.id}
                busy={busy}
                onOpen={() => setActiveId(activeId === item.id ? null : item.id)}
                onScore={(score) => register(item, score)}
                onAction={(action) => itemAction(item.id, action)}
              />
            ))}
          </ul>

          {allDone && (
            <Card className="rise flex items-center gap-4 p-5">
              <span className="grid h-9 w-9 flex-none place-items-center rounded-[--radius-sm] bg-[var(--success-soft)]">
                <CheckCircleIcon size={18} className="text-[var(--success)]" />
              </span>
              <div>
                <p className="text-sm font-semibold">Dia concluído</p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  O plano de amanhã se adapta ao que você fez hoje.
                </p>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function StreakHeader({
  streak,
  plan,
  logicalDay,
}: {
  streak: DayOpen['streak'];
  plan: DayOpen['plan'];
  logicalDay: string;
}) {
  const pct = plan.totalBlocks > 0 ? Math.round((plan.doneBlocks / plan.totalBlocks) * 100) : 0;

  return (
    <Card className="rise p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 flex-none place-items-center rounded-[--radius] bg-[var(--accent-soft)]">
            <FlameIcon size={20} className="text-[var(--accent)]" />
          </span>
          <div>
            <p className="text-[0.6875rem] font-medium uppercase tracking-widest text-[var(--faint)]">Sequência</p>
            <div className="flex items-baseline gap-1.5">
              <span className="tnum text-2xl font-bold tracking-tight">{streak.currentStreak}</span>
              <span className="text-xs text-[var(--muted)]">dias</span>
            </div>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[0.6875rem] font-medium uppercase tracking-widest text-[var(--faint)]">Recorde</p>
          <span className="tnum text-2xl font-bold tracking-tight">{streak.recordStreak}</span>
        </div>
      </div>

      <div className="mt-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[var(--muted)]">
            <span className="tnum font-semibold text-[var(--text)]">{plan.doneBlocks}</span>
            {' '}/{' '}
            <span className="tnum">{plan.totalBlocks}</span>
            {' '}blocos
          </span>
          <span className="text-[var(--faint)]">{pct}% · {formatDay(logicalDay)}</span>
        </div>
        <ProgressBar
          value={plan.doneBlocks}
          max={plan.totalBlocks}
          tone={plan.complete ? 'success' : 'accent'}
          aria-label="Progresso do dia"
        />
      </div>
    </Card>
  );
}

function PlanItemCard({
  item,
  active,
  busy,
  onOpen,
  onScore,
  onAction,
}: {
  item: PlanItem;
  active: boolean;
  busy: boolean;
  onOpen: () => void;
  onScore: (score: number) => void;
  onAction: (action: 'defer' | 'discard') => void;
}) {
  const done = item.status === 'done';
  const accuracyPct = Math.round(item.effectiveAccuracy * 100);

  return (
    <li>
      <Card className={cn('overflow-hidden', done && 'opacity-60')}>
        <button
          type="button"
          onClick={done ? undefined : onOpen}
          disabled={done}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
        >
          <span
            className={cn(
              'grid h-8 w-8 flex-none place-items-center rounded-[--radius-sm] text-xs',
              done
                ? 'bg-[var(--success-soft)] text-[var(--success)]'
                : 'bg-[var(--accent-soft)] text-[var(--accent-text)]',
            )}
          >
            {done ? <CheckCircleIcon size={16} /> : <span className="tnum font-bold">{item.blocks}</span>}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-[var(--text)]">{item.subjectName}</span>
            <span className="mt-0.5 flex items-center gap-2.5 text-xs text-[var(--faint)]">
              <span className="tnum inline-flex items-center gap-1">
                <TargetIcon size={11} /> {accuracyPct}%
              </span>
              <span className="tnum inline-flex items-center gap-1">
                <ClockIcon size={11} /> {item.daysSinceReview}d
              </span>
            </span>
          </span>
          {done && (
            <span className="text-xs font-medium text-[var(--success)]">Feito</span>
          )}
        </button>

        {active && !done && (
          <div className="border-t border-[var(--border)] bg-[var(--canvas)] px-4 py-4">
            <p className="mb-3 text-xs font-medium text-[var(--muted)]">Quantas de 5 corretas?</p>
            <div className="flex gap-2">
              {SCORES.map((score) => (
                <button
                  key={score}
                  type="button"
                  disabled={busy}
                  onClick={() => onScore(score)}
                  className="tnum flex h-10 flex-1 items-center justify-center rounded-[--radius-sm] border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] active:scale-95 disabled:opacity-50"
                >
                  {score}
                </button>
              ))}
            </div>
            <div className="mt-3 flex justify-end gap-4 text-xs">
              <button
                type="button"
                disabled={busy}
                onClick={() => onAction('defer')}
                className="font-medium text-[var(--faint)] hover:text-[var(--muted)] transition-colors"
              >
                Adiar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onAction('discard')}
                className="font-medium text-[var(--faint)] hover:text-[var(--danger)] transition-colors"
              >
                Pular hoje
              </button>
            </div>
          </div>
        )}
      </Card>
    </li>
  );
}

function EmptyState() {
  return (
    <Card className="rise p-8 text-center">
      <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-[--radius] bg-[var(--accent-soft)]">
        <TargetIcon size={22} className="text-[var(--accent)]" />
      </div>
      <p className="font-semibold tracking-tight">Monte sua rotação</p>
      <p className="mt-1.5 text-sm text-[var(--muted)]">
        Diga onde você está e montaremos seu primeiro dia de estudo adaptativo.
      </p>
      <Link href="/onboarding" className="mt-5 block">
        <Button block>Começar</Button>
      </Link>
    </Card>
  );
}

function PlanSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-28 animate-pulse rounded-[--radius-lg] bg-[var(--border)]" />
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-14 animate-pulse rounded-[--radius-lg] bg-[var(--border)]" />
        ))}
      </div>
    </div>
  );
}

function formatDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('pt-BR', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
