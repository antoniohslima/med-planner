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
  SnowflakeIcon,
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
      setError(e instanceof Error ? e.message : 'Something went wrong');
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
      setError(e instanceof Error ? e.message : 'Could not save review');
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
        <p className="font-medium">Couldn’t load today’s plan.</p>
        <p className="mt-1 text-[var(--muted)]">{error}</p>
        <Button variant="secondary" size="sm" className="mt-4" onClick={() => void load()}>
          Try again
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
            <h2 className="text-sm font-semibold text-[var(--muted)]">Today’s blocks</h2>
            {didReview && (
              <button
                type="button"
                onClick={() => void undo()}
                disabled={busy}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)]"
              >
                <UndoIcon size={15} /> Undo last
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
            <Card className="rise flex flex-col items-center gap-2 p-6 text-center">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--success-soft)] text-[var(--success)]">
                <CheckCircleIcon size={24} />
              </span>
              <p className="font-semibold">Day complete</p>
              <p className="text-sm text-[var(--muted)]">
                Every block reviewed. Tomorrow’s plan adapts to what you just did.
              </p>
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
  return (
    <Card className="rise overflow-hidden p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--faint)]">Current streak</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[var(--accent-text)]">
              <FlameIcon size={26} />
            </span>
            <span className="tnum text-4xl font-bold leading-none">{streak.currentStreak}</span>
            <span className="text-sm text-[var(--muted)]">days</span>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5 text-right">
          <Badge tone={streak.freezeStock > 0 ? 'accent' : 'neutral'}>
            <SnowflakeIcon size={13} /> {streak.freezeStock} freeze{streak.freezeStock === 1 ? '' : 's'}
          </Badge>
          <span className="text-xs text-[var(--faint)]">Best {streak.recordStreak}</span>
        </div>
      </div>

      <div className="mt-5">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium text-[var(--muted)]">
            {plan.doneBlocks} / {plan.totalBlocks} blocks
          </span>
          <span className="text-[var(--faint)]">{formatDay(logicalDay)}</span>
        </div>
        <ProgressBar
          value={plan.doneBlocks}
          max={plan.totalBlocks}
          tone={plan.complete ? 'success' : 'accent'}
          aria-label="Day progress"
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
      <Card
        interactive={!done}
        className={cn('overflow-hidden', done && 'opacity-70')}
      >
        <button
          type="button"
          onClick={done ? undefined : onOpen}
          disabled={done}
          className="flex w-full items-center gap-3 p-4 text-left"
        >
          <span
            className={cn(
              'grid h-10 w-10 flex-none place-items-center rounded-full',
              done ? 'bg-[var(--success-soft)] text-[var(--success)]' : 'bg-[var(--accent-soft)] text-[var(--accent-text)]',
            )}
          >
            {done ? <CheckCircleIcon size={22} /> : <span className="tnum text-sm font-semibold">{item.blocks}</span>}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{item.subjectName}</span>
            <span className="mt-0.5 flex items-center gap-2 text-xs text-[var(--muted)]">
              <span className="tnum inline-flex items-center gap-1">
                <TargetIcon size={13} /> {accuracyPct}%
              </span>
              <span className="tnum inline-flex items-center gap-1">
                <ClockIcon size={13} /> {item.daysSinceReview}d
              </span>
              {done && <Badge tone="success">Done</Badge>}
            </span>
          </span>
        </button>

        {active && !done && (
          <div className="border-t border-[var(--border)] p-4">
            <p className="mb-2 text-xs font-medium text-[var(--muted)]">How many of 5 correct?</p>
            <div className="grid grid-cols-6 gap-2">
              {SCORES.map((score) => (
                <button
                  key={score}
                  type="button"
                  disabled={busy}
                  onClick={() => onScore(score)}
                  className="tnum flex h-11 items-center justify-center rounded-[--radius-md] border border-[var(--border-strong)] bg-[var(--surface)] text-base font-semibold transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] active:translate-y-px disabled:opacity-50"
                >
                  {score}
                </button>
              ))}
            </div>
            <div className="mt-3 flex justify-end gap-3 text-xs">
              <button
                type="button"
                disabled={busy}
                onClick={() => onAction('defer')}
                className="font-medium text-[var(--muted)] hover:text-[var(--text)]"
              >
                Defer
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onAction('discard')}
                className="font-medium text-[var(--muted)] hover:text-[var(--danger)]"
              >
                Skip today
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
    <Card className="rise flex flex-col items-center gap-3 p-8 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]">
        <TargetIcon size={26} />
      </span>
      <div>
        <p className="font-semibold">Let’s build your rotation</p>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Tell us where you are and we’ll assemble your first adaptive study day.
        </p>
      </div>
      <Link href="/onboarding" className="w-full">
        <Button block size="lg">
          Get started
        </Button>
      </Link>
    </Card>
  );
}

function PlanSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-32 animate-pulse rounded-[--radius-lg] bg-[var(--surface-2)]" />
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[72px] animate-pulse rounded-[--radius-lg] bg-[var(--surface-2)]" />
        ))}
      </div>
    </div>
  );
}

function formatDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
