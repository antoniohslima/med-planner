'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type CSSProperties } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { cn } from '@/components/ui/cn';
import {
  CalendarPlusIcon,
  CheckIcon,
  ClockIcon,
  HeartPulseIcon,
  PlusIcon,
  SnowflakeIcon,
  SparklesIcon,
  TargetIcon,
  UndoIcon,
} from '@/components/ui/icons';
import { ApiClientError, apiGet, apiSend } from '@/lib/api-client';
import { describeApiError } from '@/lib/api-error-messages';
import { formatGreeting } from '@/lib/greeting';

import { AddSubjectToDayModal } from './AddSubjectToDayModal';

interface PlanItem {
  id: string;
  subjectId: string;
  subjectName: string;
  blocks: number;
  status: 'pending' | 'done' | 'deferred' | 'discarded';
  effectiveAccuracy: number;
  daysSinceReview: number;
  kind: 'new' | 'review';
  whyToday: string;
  nextReviewInDays: number;
}

interface DayOpen {
  logicalDay: string;
  plan: {
    planId: string;
    items: PlanItem[];
    totalBlocks: number;
    doneBlocks: number;
    complete: boolean;
    newQuestions: number;
    reviewQuestions: number;
    newDoneQuestions: number;
    reviewDoneQuestions: number;
  };
  streak: { currentStreak: number; recordStreak: number; freezeStock: number };
}

interface ProfileSummary {
  onboarded: boolean;
  user?: {
    displayName?: string | null;
    name?: string | null;
    timezone?: string | null;
  } | null;
}

interface GuidedDaySessionSummary {
  id: string;
  status: 'in_progress' | 'paused' | 'finished';
  totalQuestions: number;
  answeredCount: number;
  guided: {
    missingSubjects: { subjectId: string; subjectName: string }[];
    newQuestions: number;
    reviewQuestions: number;
  } | null;
}

interface GuidedDayResult {
  session: GuidedDaySessionSummary | null;
  guided: {
    missingSubjects: { subjectId: string; subjectName: string }[];
  } | null;
}

export default function DayPlanPage() {
  const router = useRouter();
  const [data, setData] = useState<DayOpen | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [didReview, setDidReview] = useState(false);
  const [onboarded, setOnboarded] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [guidedSession, setGuidedSession] = useState<GuidedDaySessionSummary | null>(null);
  const [guidedBusy, setGuidedBusy] = useState(false);
  const [guidedWarning, setGuidedWarning] = useState<string | null>(null);
  const [greeting, setGreeting] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const day = await apiSend<DayOpen>('/api/v1/day/open', 'POST');
      const me = await apiGet<ProfileSummary>('/api/v1/me');
      const guided = await apiGet<GuidedDayResult>('/api/v1/questions/guided-day').catch(
        () => null,
      );
      setData(day);
      setOnboarded(me.onboarded);
      setGreeting(
        formatGreeting(
          new Date(),
          me.user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
          me.user?.displayName ?? me.user?.name,
        ),
      );
      setGuidedSession(guided?.session ?? null);
      setError(null);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.push('/login');
        return;
      }
      setError(describeApiError(e, 'Tente novamente em instantes.'));
    }
  }, [router]);

  useEffect(() => {
    async function run() {
      await load();
    }
    void run();
  }, [load]);

  async function startGuidedDay() {
    setGuidedBusy(true);
    setGuidedWarning(null);
    try {
      const result = await apiSend<GuidedDayResult>('/api/v1/questions/guided-day', 'POST');
      if (result.session) {
        router.push(`/questions?session_id=${result.session.id}`);
        return;
      }
      const missingNames = result.guided?.missingSubjects.map(
        (subject) => subject.subjectName,
      );
      setGuidedWarning(
        missingNames && missingNames.length > 0
          ? `Ainda não há questões no acervo para: ${missingNames.join(', ')}. Você pode montar uma sessão manual de outro assunto em Questões.`
          : 'Não foi possível montar a sessão do dia com o acervo atual. Você pode montar uma sessão manual em Questões.',
      );
    } catch {
      setGuidedWarning('Não foi possível começar a sessão do dia agora.');
    } finally {
      setGuidedBusy(false);
    }
  }

  async function register(item: PlanItem, correctCount: number) {
    setBusy(true);
    setActionError(null);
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
      setActionError(describeApiError(e, 'Não foi possível salvar a revisão. Tente novamente.'));
    } finally {
      setBusy(false);
    }
  }

  async function itemAction(id: string, action: 'defer' | 'discard') {
    setBusy(true);
    setActionError(null);
    try {
      await apiSend(`/api/v1/day/items/${id}/${action}`, 'POST');
      setActiveId(null);
      await load();
    } catch (e) {
      setActionError(describeApiError(e, 'Não foi possível atualizar o item. Tente novamente.'));
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    setBusy(true);
    setActionError(null);
    try {
      await apiSend('/api/v1/reviews/last', 'DELETE');
      await load();
    } catch (e) {
      setActionError(describeApiError(e, 'Não foi possível desfazer a revisão. Tente novamente.'));
    } finally {
      setBusy(false);
    }
  }

  if (error && !data) {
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
  const remaining = Math.max(0, plan.totalBlocks - plan.doneBlocks);

  return (
    <div className="flex w-full max-w-[1180px] flex-col gap-6">
      {/* Page header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          {greeting && (
            <span className="font-display text-[1.375rem] font-extrabold tracking-[-0.02em] text-[var(--text)]">
              {greeting}
            </span>
          )}
          <span className="text-[0.8125rem] text-[var(--muted)]">{formatLongDay(logicalDay)}</span>
          <h1 className="text-2xl font-bold tracking-[-0.02em]">Plano do dia</h1>
        </div>
        <div className="flex items-center gap-2.5 rounded-[10px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2 transition-shadow duration-[var(--duration-base)] hover:shadow-[var(--shadow-1)]">
          <HeartPulseIcon size={18} className="heartbeat text-[var(--accent)]" />
          <span className="tnum text-sm font-semibold text-[var(--accent-text)]">
            Sequência de {streak.currentStreak} {streak.currentStreak === 1 ? 'dia' : 'dias'}
          </span>
        </div>
      </div>

      {(actionError ?? error) && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-[10px] border border-[var(--danger)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger-text)]"
        >
          <span>{actionError ?? error}</span>
          <button
            type="button"
            className="font-semibold underline-offset-2 hover:underline"
            onClick={() => {
              setActionError(null);
              setError(null);
            }}
          >
            Fechar
          </button>
        </div>
      )}

      {plan.items.length === 0 ? (
        <EmptyState onboarded={onboarded} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          {/* Blocks column */}
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[1.0625rem] font-bold tracking-[-0.01em]">Assuntos de hoje</h2>
              <div className="flex items-center gap-3">
                {didReview && (
                  <button
                    type="button"
                    onClick={() => void undo()}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)] cursor-pointer transition-colors duration-[var(--duration-fast)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:text-[var(--text)]"
                  >
                    <UndoIcon size={15} /> Desfazer
                  </button>
                )}
                <Button size="sm" onClick={() => setAddOpen(true)}>
                  <PlusIcon size={14} strokeWidth={3} /> Adicionar assunto
                </Button>
              </div>
            </div>

            {(
              [
                {
                  kind: 'new' as const,
                  title: 'Questões novas',
                  total: plan.newQuestions,
                  done: plan.newDoneQuestions,
                },
                {
                  kind: 'review' as const,
                  title: 'Revisões',
                  total: plan.reviewQuestions,
                  done: plan.reviewDoneQuestions,
                },
              ]
            )
              .filter((section) => section.total > 0)
              .map((section) => (
                <div key={section.kind} className="flex flex-col gap-2.5">
                  <div className="flex items-baseline justify-between">
                    <h3 className="text-sm font-bold tracking-[-0.01em]">{section.title}</h3>
                    <span className="tnum text-xs text-[var(--muted)]">
                      {section.done} de {section.total} questões
                    </span>
                  </div>
                  <ul className="stagger-children flex flex-col gap-2.5">
                    {visible
                      .filter((item) => item.kind === section.kind)
                      .map((item, idx) => (
                        <PlanItemCard
                          key={item.id}
                          index={idx}
                          item={item}
                          active={activeId === item.id}
                          busy={busy}
                          onOpen={() => setActiveId(activeId === item.id ? null : item.id)}
                          onScore={(score) => register(item, score)}
                          onAction={(action) => itemAction(item.id, action)}
                        />
                      ))}
                  </ul>
                </div>
              ))}
          </div>

          {/* Summary rail */}
          <div className="order-first flex flex-col gap-4 lg:order-none">
            <GuidedDayCard
              plan={plan}
              session={guidedSession}
              busy={guidedBusy}
              warning={guidedWarning}
              onStart={() => void startGuidedDay()}
            />
            <StreakCard streak={streak} plan={plan} />
            <CompletionCard done={allDone} remaining={remaining} started={plan.doneBlocks > 0} />
          </div>
        </div>
      )}

      <AddSubjectToDayModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        excludedSubjectIds={new Set(plan.items.map((item) => item.subjectId))}
        onAdded={load}
      />
    </div>
  );
}

function GuidedDayCard({
  plan,
  session,
  busy,
  warning,
  onStart,
}: {
  plan: DayOpen['plan'];
  session: GuidedDaySessionSummary | null;
  busy: boolean;
  warning: string | null;
  onStart: () => void;
}) {
  const pendingQuestions = Math.max(
    0,
    plan.newQuestions - plan.newDoneQuestions + plan.reviewQuestions - plan.reviewDoneQuestions,
  );
  const finished = session?.status === 'finished';
  const buttonLabel = finished
    ? 'Ver resumo do dia'
    : session
      ? 'Continuar o dia'
      : 'Começar o dia';
  const missingNames = session?.guided?.missingSubjects.map((subject) => subject.subjectName);
  return (
    <Card className="flex flex-col gap-3 border-[var(--accent-border)] bg-[var(--accent-soft)] p-5">
      <div className="flex flex-col gap-1">
        <span className="text-base font-bold tracking-[-0.01em]">Sessão do dia guiada</span>
        <span className="text-[0.8125rem] leading-relaxed text-[var(--muted)]">
          {session
            ? `${session.answeredCount} de ${session.totalQuestions} questões respondidas${
                session.guided
                  ? ` · ${session.guided.newQuestions} novas e ${session.guided.reviewQuestions} revisões`
                  : ''
              }.`
            : `O Pulso monta a sessão pelo plano: ${plan.newQuestions - plan.newDoneQuestions} questões novas e ${plan.reviewQuestions - plan.reviewDoneQuestions} revisões.`}
        </span>
      </div>
      {missingNames && missingNames.length > 0 && (
        <p className="rounded-[8px] bg-[var(--surface)] px-3 py-2 text-xs leading-relaxed text-[var(--muted)]">
          Sem questões no acervo para: {missingNames.join(', ')}. A sessão ficou menor, sem
          inventar questões.
        </p>
      )}
      {warning && <p className="text-xs leading-relaxed text-[var(--danger)]">{warning}</p>}
      <Button
        size="lg"
        disabled={busy || (!session && pendingQuestions === 0)}
        onClick={onStart}
        className="w-full"
      >
        {busy ? 'Montando sua sessão…' : buttonLabel}
      </Button>
      <p className="text-center text-xs leading-relaxed text-[var(--muted)]">
        Quer estudar um assunto específico fora do plano?{' '}
        <Link href="/questions" className="font-semibold text-[var(--accent-text)] underline">
          Monte uma sessão manual
        </Link>
        .
      </p>
    </Card>
  );
}

function StreakCard({ streak, plan }: { streak: DayOpen['streak']; plan: DayOpen['plan'] }) {
  const pct = plan.totalBlocks > 0 ? Math.round((plan.doneBlocks / plan.totalBlocks) * 100) : 0;
  const totalQuestions = plan.totalBlocks * 5;
  const doneQuestions = plan.doneBlocks * 5;
  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[var(--accent-soft)]">
            <HeartPulseIcon size={24} className="heartbeat text-[var(--accent)]" />
          </span>
          <div className="flex flex-col">
            <span className="text-xs text-[var(--muted)]">Sequência</span>
            <span className="tnum text-[1.375rem] font-bold tracking-[-0.02em]">
              {streak.currentStreak} {streak.currentStreak === 1 ? 'dia' : 'dias'}
            </span>
          </div>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-xs text-[var(--muted)]">Recorde</span>
          <span className="tnum text-[1.375rem] font-bold tracking-[-0.02em]">{streak.recordStreak}</span>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[0.8125rem]">
          <span className="font-semibold">
            <span className="tnum">{doneQuestions}</span> / <span className="tnum">{totalQuestions}</span> questões
          </span>
          <span className="tnum text-[var(--muted)]">{pct}%</span>
        </div>
        <ProgressBar
          value={pct}
          className="h-2"
          animated={pct > 0 && pct < 100}
          aria-label={`Progresso do dia: ${pct}%`}
        />
      </div>

      <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-3 text-center">
        <div className="rounded-[8px] bg-[var(--surface-2)] px-2 py-2">
          <span className="tnum block text-base font-bold">
            {plan.newDoneQuestions}/{plan.newQuestions}
          </span>
          <span className="text-[0.6875rem] font-medium text-[var(--muted)]">questões novas</span>
        </div>
        <div className="rounded-[8px] bg-[var(--surface-2)] px-2 py-2">
          <span className="tnum block text-base font-bold">
            {plan.reviewDoneQuestions}/{plan.reviewQuestions}
          </span>
          <span className="text-[0.6875rem] font-medium text-[var(--muted)]">revisões</span>
        </div>
      </div>

      {streak.freezeStock > 0 && (
        <div className="flex items-center gap-2 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted)]">
          <SnowflakeIcon size={15} className="text-[var(--faint)]" />
          <span className="tnum">
            {streak.freezeStock} {streak.freezeStock === 1 ? 'proteção disponível' : 'proteções disponíveis'}
          </span>
        </div>
      )}
    </Card>
  );
}

function CompletionCard({
  done,
  remaining,
  started,
}: {
  done: boolean;
  remaining: number;
  started: boolean;
}) {
  const heading = done ? 'Dia concluído' : started ? 'Quase lá' : 'Vamos começar';
  const remainingQuestions = remaining * 5;
  const message = done
    ? 'O plano de amanhã se adapta ao que você fez hoje.'
    : `${remainingQuestions === 1 ? 'Falta 1 questão' : `Faltam ${remainingQuestions} questões`}. O plano de amanhã se adapta ao que você fizer hoje.`;

  return (
    <Card
      className={cn(
        'flex flex-col items-center gap-2.5 p-6 text-center',
        done ? 'rise border-[var(--accent-border)]' : 'border-[var(--border)]',
      )}
    >
      <span
        className={cn(
          'grid h-14 w-14 place-items-center rounded-full bg-[var(--accent-soft)]',
          done && 'scale-in',
        )}
      >
        <CheckIcon size={30} strokeWidth={2.6} className="text-[var(--accent)]" />
      </span>
      <span className="text-[1.125rem] font-bold tracking-[-0.02em]">{heading}</span>
      <span className="text-[0.8125rem] leading-relaxed text-[var(--muted)]">{message}</span>
    </Card>
  );
}

function PlanItemCard({
  item,
  index,
  active,
  busy,
  onOpen,
  onScore,
  onAction,
}: {
  item: PlanItem;
  index: number;
  active: boolean;
  busy: boolean;
  onOpen: () => void;
  onScore: (score: number) => void;
  onAction: (action: 'defer' | 'discard') => void;
}) {
  const done = item.status === 'done';
  const accuracyPct = Math.round(item.effectiveAccuracy * 100);
  const questions = item.blocks * 5;
  const style = { '--i': Math.min(index, 6) } as CSSProperties;

  return (
    <li style={style}>
      <Card
        className={cn(
          'overflow-hidden transition-[border-color,box-shadow,transform] duration-[var(--duration-base)] ease-[var(--ease-out)]',
          done && 'opacity-70',
          !done && 'hover:shadow-[var(--shadow-1)]',
          active && !done && 'border-[var(--accent)] shadow-[0_6px_20px_rgba(22,163,74,0.14)]',
        )}
      >
        <button
          type="button"
          onClick={done ? undefined : onOpen}
          disabled={done}
          aria-expanded={active}
          className={cn(
            'flex w-full items-center gap-3.5 p-4 text-left',
            !done && 'cursor-pointer',
            'focus-visible:outline-none focus-visible:bg-[var(--surface-2)]',
          )}
        >
          <span
            className={cn(
              'flex h-11 w-14 flex-none flex-col items-center justify-center gap-0 rounded-[8px] transition-[background-color,color,transform] duration-[var(--duration-base)] ease-[var(--ease-out)]',
              done
                ? 'scale-in rounded-full bg-[var(--accent)] text-white shadow-[var(--shadow-accent)]'
                : 'bg-[var(--accent-soft)] text-[var(--accent-text)]',
            )}
            aria-label={done ? 'Concluído' : `${questions} questões`}
          >
            {done ? (
              <CheckIcon size={24} strokeWidth={3} />
            ) : (
              <>
                <span className="tnum text-[1.1875rem] font-bold leading-none">{questions}</span>
                <span className="text-[0.625rem] font-semibold uppercase tracking-[0.06em] opacity-80">
                  quest.
                </span>
              </>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-semibold text-[var(--text)]">{item.subjectName}</span>
            <span className="mt-0.5 block text-[0.8125rem] text-[var(--muted)]">
              {item.whyToday} · volta em {item.nextReviewInDays}{' '}
              {item.nextReviewInDays === 1 ? 'dia' : 'dias'}
            </span>
            <span className="tnum mt-0.5 flex items-center gap-4 text-[0.8125rem] text-[var(--muted)]">
              {item.kind === 'new' ? (
                <span className="inline-flex items-center gap-1.5">
                  <TargetIcon size={14} /> Ainda não estudado
                </span>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <TargetIcon size={14} /> {accuracyPct}% de acerto
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ClockIcon size={14} /> há {item.daysSinceReview}{' '}
                    {item.daysSinceReview === 1 ? 'dia' : 'dias'}
                  </span>
                </>
              )}
            </span>
          </span>
          {done && <span className="text-sm font-semibold text-[var(--accent-text)]">Feito</span>}
        </button>

        {/* Reveal panel — grid-template-rows animates from 0 to intrinsic height. */}
        <div className="reveal" data-open={active && !done ? 'true' : 'false'}>
          <div>
            <div className="flex flex-col gap-3 border-t border-[var(--border)] bg-[var(--surface-2)] p-4">
              <p className="text-[0.8125rem] font-semibold">
                Quantas de {questions} você acertou?
              </p>
              <ScoreInput total={questions} busy={busy} onSubmit={onScore} />
              <div className="flex justify-end gap-5 text-[0.8125rem]">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onAction('defer')}
                  className="link-underline font-medium text-[var(--muted)] cursor-pointer transition-colors duration-[var(--duration-fast)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:text-[var(--text)]"
                >
                  Adiar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onAction('discard')}
                  className="link-underline font-medium text-[var(--muted)] cursor-pointer transition-colors duration-[var(--duration-fast)] hover:text-[var(--danger)] focus-visible:outline-none focus-visible:text-[var(--danger)]"
                >
                  Pular hoje
                </button>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </li>
  );
}

function ScoreInput({
  total,
  busy,
  onSubmit,
}: {
  total: number;
  busy: boolean;
  onSubmit: (correct: number) => void;
}) {
  const [value, setValue] = useState(0);
  const clamp = (n: number) => Math.max(0, Math.min(total, n));

  // Up to 10 questions: one tap per option. Beyond that: a stepper.
  if (total <= 10) {
    return (
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: total + 1 }, (_, score) => (
          <button
            key={score}
            type="button"
            disabled={busy}
            onClick={() => onSubmit(score)}
            className="tnum flex h-[46px] min-w-[46px] flex-1 items-center justify-center rounded-[9px] border border-[var(--border-strong)] bg-[var(--surface)] text-[1.0625rem] font-semibold cursor-pointer transition-[background-color,border-color,color,transform,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:-translate-y-[1px] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] hover:shadow-[var(--shadow-1)] active:scale-95 active:duration-[var(--duration-instant)] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
          >
            {score}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Diminuir"
          disabled={busy || value <= 0}
          onClick={() => setValue((v) => clamp(v - 1))}
          className="grid h-11 w-11 flex-none place-items-center rounded-[9px] border border-[var(--border-strong)] bg-[var(--surface)] text-xl font-bold cursor-pointer transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
        >
          −
        </button>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={total}
          value={value}
          disabled={busy}
          onChange={(e) => setValue(clamp(Number(e.target.value) || 0))}
          className="tnum h-11 w-full min-w-0 flex-1 rounded-[9px] border border-[var(--border-strong)] bg-[var(--surface)] text-center text-[1.25rem] font-bold outline-none transition-[border-color,box-shadow] focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
          aria-label={`Acertos de ${total}`}
        />
        <span className="tnum flex-none text-sm font-medium text-[var(--muted)]">/ {total}</span>
        <button
          type="button"
          aria-label="Aumentar"
          disabled={busy || value >= total}
          onClick={() => setValue((v) => clamp(v + 1))}
          className="grid h-11 w-11 flex-none place-items-center rounded-[9px] border border-[var(--border-strong)] bg-[var(--surface)] text-xl font-bold cursor-pointer transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
        >
          +
        </button>
      </div>
      <Button disabled={busy} onClick={() => onSubmit(value)} className="w-full">
        Registrar {value} de {total}
      </Button>
    </div>
  );
}

function EmptyState({ onboarded }: { onboarded: boolean }) {
  return (
    <div className="rise flex flex-1 items-center justify-center py-8">
      <div className="flex max-w-[460px] flex-col items-center gap-[18px] text-center">
        <span className="grid h-[88px] w-[88px] place-items-center rounded-[24px] border border-[var(--accent-border)] bg-[var(--accent-soft)]">
          <CalendarPlusIcon size={42} strokeWidth={1.8} className="text-[var(--accent)]" />
        </span>
        <div className="flex flex-col gap-2">
          <h2 className="text-2xl font-bold tracking-[-0.02em]">Seu plano começa aqui</h2>
          <p className="text-[0.9375rem] leading-relaxed text-[var(--muted)]">
            Configure suas áreas de foco e seu ritmo diário. O Pulso monta o primeiro plano de
            blocos automaticamente.
          </p>
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
          {!onboarded && (
            <Link href="/onboarding">
              <Button size="lg">
                <SparklesIcon size={18} /> Configurar meu plano
              </Button>
            </Link>
          )}
          <Link href="/meta">
            <Button variant="secondary" size="lg">
              <TargetIcon size={18} /> Definir minha meta
            </Button>
          </Link>
          <Link href="/catalog">
            <Button variant="secondary" size="lg">
              Ver catálogo
            </Button>
          </Link>
        </div>
        <span className="mt-2 inline-flex items-center gap-2 text-[0.8125rem] text-[var(--faint)]">
          <ClockIcon size={15} /> Leva menos de 1 minuto
        </span>
      </div>
    </div>
  );
}

function PlanSkeleton() {
  return (
    <div className="flex w-full max-w-[1180px] flex-col gap-6">
      <div className="shimmer h-10 w-56 rounded-[var(--radius)]" />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="stagger-children flex flex-col gap-2.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{ ['--i' as string]: i }}
              className="shimmer h-[76px] rounded-[var(--radius-lg)]"
            />
          ))}
        </div>
        <div className="shimmer order-first h-40 rounded-[var(--radius-lg)] lg:order-none" />
      </div>
    </div>
  );
}

function formatLongDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('pt-BR', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
