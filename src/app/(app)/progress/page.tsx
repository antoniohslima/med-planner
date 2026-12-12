'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StudyChart } from '@/components/ui/StudyChart';
import { cn } from '@/components/ui/cn';
import {
  AlertIcon,
  ChevronDownIcon,
  ClockIcon,
  LineChartIcon,
  PlayIcon,
} from '@/components/ui/icons';
import { apiGet } from '@/lib/api-client';

type ReviewStatus = 'new' | 'onTrack' | 'overdue' | 'mandatory';

interface SubjectView {
  subjectId: string;
  name: string;
  weight: number;
  effectiveAccuracy: number;
  reviewCount: number;
  daysSinceReview: number | null;
  reviewStatus: ReviewStatus;
  alert: boolean;
}

interface AreaView {
  areaId: string;
  name: string;
  effectiveAccuracy: number;
  subjectCount: number;
  reviewedCount: number;
  subjects: SubjectView[];
}

interface AreaQuestionProgress {
  areaId: string;
  name: string;
  doneQuestions: number;
  totalQuestions: number;
  remainingQuestions: number;
  percent: number;
  accuracyPercent: number | null;
}

interface QuestionBankProgress {
  areas: AreaQuestionProgress[];
  doneQuestions: number;
  totalQuestions: number;
  remainingQuestions: number;
  percent: number;
}

interface Overview {
  areas: AreaView[];
  questionBank: QuestionBankProgress;
  totalActiveSubjects: number;
  dailyGoalBlocks: number;
  estimatedCycleDays: number;
  alerts: string[];
  coverage: {
    highIncidenceTotal: number;
    highIncidenceStudied: number;
    percent: number;
    examDate: string | null;
    daysToExam: number | null;
  };
}

interface DayHistory {
  date: string;
  blocksReviewed: number;
}

const statusTone: Record<ReviewStatus, 'neutral' | 'success' | 'warning' | 'danger'> = {
  new: 'neutral',
  onTrack: 'success',
  overdue: 'warning',
  mandatory: 'danger',
};
const statusLabel: Record<ReviewStatus, string> = {
  new: 'Nunca visto',
  onTrack: 'Em dia',
  overdue: 'Atrasado',
  mandatory: 'Urgente',
};

/** Accuracy → semantic tone. */
function accTone(pct: number): 'accent' | 'warning' | 'danger' {
  if (pct >= 75) return 'accent';
  if (pct >= 50) return 'warning';
  return 'danger';
}
const accTextClass: Record<'accent' | 'warning' | 'danger', string> = {
  accent: 'text-[var(--accent-text)]',
  warning: 'text-[var(--warning-text)]',
  danger: 'text-[var(--danger-text)]',
};
export default function ProgressPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [history, setHistory] = useState<DayHistory[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const [overview, hist] = await Promise.all([
          apiGet<Overview>('/api/v1/progress'),
          apiGet<{ days: DayHistory[] }>('/api/v1/reviews/history').catch(() => ({ days: [] })),
        ]);
        setData(overview);
        setHistory(hist.days);
        // Expand the first area by default, matching the design.
        if (overview.areas.length > 0) setOpen(overview.areas[0].areaId);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Falha ao carregar progresso');
      }
    }
    void load();
  }, []);

  if (error) return <Card className="p-5 text-sm text-[var(--danger)]">{error}</Card>;
  if (!data) return <div className="shimmer h-64 w-full max-w-[1180px] rounded-[var(--radius-lg)]" />;

  if (data.totalActiveSubjects === 0) {
    return <ProgressEmptyState questionBank={data.questionBank} />;
  }

  return (
    <div className="flex w-full max-w-[1180px] flex-col gap-6">
      <h1 className="text-2xl font-bold tracking-[-0.02em]">Progresso</h1>

      {/* Top: chart + summary/alert */}
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        {history.length > 0 ? (
          <Card className="flex flex-col gap-4 p-5">
            <span className="text-[0.9375rem] font-semibold">Blocos concluídos — últimos 7 dias</span>
            <StudyChart days={history} />
          </Card>
        ) : (
          <Card className="flex items-center justify-center p-5 text-sm text-[var(--muted)]">
            Ainda sem histórico de blocos concluídos.
          </Card>
        )}

        <div className="flex flex-col gap-4">
          <Card className="flex items-start gap-3.5 p-5">
            <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]">
              <ClockIcon size={22} />
            </span>
            <p className="text-sm leading-relaxed">
              Revisando <b className="tnum">{data.totalActiveSubjects}</b> assuntos a{' '}
              <b className="tnum">{data.dailyGoalBlocks}</b> blocos/dia — um ciclo completo leva cerca de{' '}
              <b className="tnum">{data.estimatedCycleDays}</b> dias.
            </p>
          </Card>

          <Card className="flex flex-col gap-3 p-5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-semibold">Cobertura de alta incidência</span>
              <span className="tnum text-xl font-bold">{data.coverage.percent}%</span>
            </div>
            <div className="h-[7px] overflow-hidden rounded-full bg-[var(--canvas)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-[var(--duration-slow)]"
                style={{ width: `${data.coverage.percent}%` }}
              />
            </div>
            <p className="tnum text-[0.8125rem] leading-relaxed text-[var(--muted)]">
              {data.coverage.highIncidenceStudied} de {data.coverage.highIncidenceTotal}{' '}
              assuntos de alta incidência para as suas bancas já estudados ou revisados.
            </p>
            {data.coverage.examDate && data.coverage.daysToExam !== null && (
              <p className="tnum text-[0.8125rem] font-medium">
                {data.coverage.daysToExam >= 0
                  ? `Faltam ${data.coverage.daysToExam} ${data.coverage.daysToExam === 1 ? 'dia' : 'dias'} para a prova`
                  : 'A data da prova já passou — atualize em Minha meta'}
              </p>
            )}
            {!data.coverage.examDate && (
              <p className="text-[0.8125rem] text-[var(--muted)]">
                Informe a data da prova em{' '}
                <Link href="/meta" className="font-semibold text-[var(--accent-text)]">
                  Minha meta
                </Link>{' '}
                para ver a contagem regressiva.
              </p>
            )}
          </Card>

          {data.alerts.length > 0 && (
            <Card className="flex flex-col gap-2 border-[var(--warning-border)] bg-[var(--warning-soft)] p-5">
              <div className="flex items-center gap-2">
                <AlertIcon size={18} className="text-[var(--warning-text)]" />
                <span className="text-sm font-bold text-[var(--warning-text)]">Atenção necessária</span>
              </div>
              <ul className="flex flex-col gap-1.5 text-[0.8125rem] leading-snug text-[var(--warning-text)]">
                {data.alerts.map((alert) => (
                  <li key={alert}>• {alert}</li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <AreaQuestionProgressSection questionBank={data.questionBank} />

      {/* Per area */}
      <h2 className="text-[1.0625rem] font-bold tracking-[-0.01em]">Por área</h2>
      <div className="stagger-children grid items-start gap-4 md:grid-cols-2">
        {data.areas.map((area, i) => {
          const expanded = open === area.areaId;
          const pct = Math.round(area.effectiveAccuracy * 100);
          const tone = accTone(pct);
          const barPct =
            area.subjectCount > 0 ? Math.round((area.reviewedCount / area.subjectCount) * 100) : 0;
          return (
            <div key={area.areaId} style={{ ['--i' as string]: Math.min(i, 6) }}>
              <Card
                className={cn(
                  'overflow-hidden transition-[border-color,box-shadow] duration-[var(--duration-base)]',
                  expanded
                    ? 'border-[var(--border-strong)] shadow-[var(--shadow-1)]'
                    : 'hover:shadow-[var(--shadow-1)]',
                )}
              >
                <button
                  type="button"
                  onClick={() => setOpen(expanded ? null : area.areaId)}
                  className="group flex w-full flex-col gap-2.5 p-4 text-left cursor-pointer transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:bg-[var(--surface-2)]"
                  aria-expanded={expanded}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[0.9375rem] font-semibold">{area.name}</span>
                    <span className="flex items-center gap-2.5">
                      <span className={cn('tnum text-sm font-bold', accTextClass[tone])}>{pct}%</span>
                      <ChevronDownIcon
                        size={18}
                        className={cn(
                          'text-[var(--muted)] transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)]',
                          expanded && 'rotate-180 text-[var(--text)]',
                        )}
                      />
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="h-[7px] flex-1 overflow-hidden rounded-full bg-[var(--canvas)]">
                      <div
                        className={cn(
                          'h-full rounded-full transition-[width] duration-[var(--duration-slow)] ease-[var(--ease-out)]',
                          tone === 'accent'
                            ? 'bg-[var(--accent)]'
                            : tone === 'warning'
                              ? 'bg-[var(--warning)]'
                              : 'bg-[var(--danger)]',
                        )}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                    <span className="tnum flex-none text-xs text-[var(--muted)]">
                      {area.reviewedCount}/{area.subjectCount}
                    </span>
                  </div>
                </button>

                {/* Reveal panel */}
                <div className="reveal" data-open={expanded && area.subjects.length > 0 ? 'true' : 'false'}>
                  <div>
                    <ul className="flex flex-col border-t border-[var(--border)] bg-[var(--surface-2)]">
                      {area.subjects.map((subject) => (
                        <li
                          key={subject.subjectId}
                          className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-3 first:border-t-0 transition-colors duration-[var(--duration-fast)] hover:bg-[color-mix(in_srgb,var(--surface)_50%,var(--surface-2))]"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-[0.8125rem] font-medium">{subject.name}</span>
                            <span className="tnum mt-0.5 block text-[0.6875rem] text-[var(--faint)]">
                              {Math.round(subject.effectiveAccuracy * 100)}% · {subject.reviewCount} revisões
                              {subject.daysSinceReview !== null && ` · ${subject.daysSinceReview}d`}
                            </span>
                          </span>
                          <Badge tone={statusTone[subject.reviewStatus]}>
                            {statusLabel[subject.reviewStatus]}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </Card>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Ghost bars for the placeholder chart shown before any study happens. */
const GHOST_WEEK: { label: string; h: number }[] = [
  { label: 'seg', h: 46 },
  { label: 'ter', h: 88 },
  { label: 'qua', h: 62 },
  { label: 'qui', h: 104 },
  { label: 'sex', h: 74 },
  { label: 'sáb', h: 120 },
  { label: 'hoje', h: 54 },
];

function formatCount(value: number): string {
  return value.toLocaleString('pt-BR');
}

function BrandHeart() {
  return (
    <svg viewBox="0 0 48 48" className="heartbeat h-9 w-9 flex-none" aria-hidden="true">
      <path
        d="M24 42S6 30 6 17.5C6 10.6 11.4 6 17.5 6c3 0 5.4 1.4 6.5 3.4C25.1 7.4 27.5 6 30.5 6 36.6 6 42 10.6 42 17.5 42 30 24 42 24 42z"
        fill="var(--accent)"
      />
      <polyline
        points="10,23 17,23 20,16 24,29 27,23 38,23"
        fill="none"
        stroke="var(--accent-contrast)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TotalProgressRing({ questionBank }: { questionBank: QuestionBankProgress }) {
  const radius = 62;
  const circumference = 2 * Math.PI * radius;
  const filled = (Math.min(100, Math.max(0, questionBank.percent)) / 100) * circumference;
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <div
        className="relative h-[152px] w-[152px]"
        role="progressbar"
        aria-valuenow={questionBank.percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progresso total: ${questionBank.percent}% do acervo concluído`}
      >
        <svg viewBox="0 0 152 152" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="76"
            cy="76"
            r={radius}
            fill="none"
            stroke="var(--canvas)"
            strokeWidth="13"
          />
          {filled > 0 && (
            <circle
              cx="76"
              cy="76"
              r={radius}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="13"
              strokeLinecap="round"
              strokeDasharray={`${filled} ${circumference}`}
              className="transition-[stroke-dasharray] duration-[var(--duration-slow)] ease-[var(--ease-out)]"
            />
          )}
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <BrandHeart />
        </div>
      </div>
      <span className="tnum font-display text-4xl font-extrabold tracking-[-0.02em] text-[var(--accent-text)]">
        {questionBank.percent}%
      </span>
      <span className="tnum text-[0.8125rem] leading-relaxed text-[var(--muted)]">
        {formatCount(questionBank.doneQuestions)} de {formatCount(questionBank.totalQuestions)}{' '}
        questões · faltam {formatCount(questionBank.remainingQuestions)}
      </span>
    </div>
  );
}

function AreaQuestionProgressSection({ questionBank }: { questionBank: QuestionBankProgress }) {
  if (questionBank.areas.length === 0) return null;
  return (
    <Card className="flex flex-col gap-5 p-5">
      <div>
        <h2 className="font-display text-xl font-extrabold tracking-[-0.02em]">
          Progresso por grande área
        </h2>
        <p className="mt-1 text-[0.8125rem] leading-relaxed text-[var(--muted)]">
          Quanto do acervo de cada área você já fez — e quantas questões faltam.
        </p>
      </div>

      <TotalProgressRing questionBank={questionBank} />

      <div className="flex flex-col gap-5">
        {questionBank.areas.map((area) => (
          <div key={area.areaId}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className="text-[0.9375rem] font-semibold">{area.name}</span>
              <span className="tnum font-display text-[1.0625rem] font-extrabold text-[var(--accent-text)]">
                {area.percent}%
              </span>
            </div>
            <div
              className="h-3 overflow-hidden rounded-full border border-[var(--border)] bg-[var(--canvas)]"
              role="progressbar"
              aria-valuenow={area.percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${area.name}: ${area.percent}% concluído`}
            >
              <div
                className="h-full rounded-full bg-[linear-gradient(90deg,var(--accent),var(--accent-hover))] transition-[width] duration-[var(--duration-slow)] ease-[var(--ease-out)]"
                style={{ width: `${area.percent}%` }}
              />
            </div>
            <div className="tnum mt-1.5 flex flex-wrap justify-between gap-x-4 gap-y-0.5 text-xs font-medium text-[var(--muted)]">
              <span>
                {formatCount(area.doneQuestions)} de {formatCount(area.totalQuestions)} questões ·
                faltam {formatCount(area.remainingQuestions)}
              </span>
              {area.accuracyPercent !== null && (
                <span className="font-semibold text-[var(--success-text)]">
                  {area.accuracyPercent}% de acertos
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

    </Card>
  );
}

function ProgressEmptyState({ questionBank }: { questionBank: QuestionBankProgress }) {
  return (
    <div className="flex w-full max-w-[1180px] flex-col gap-6">
      <h1 className="text-2xl font-bold tracking-[-0.02em]">Progresso</h1>

      <AreaQuestionProgressSection questionBank={questionBank} />

      {/* Ghost chart */}
      <Card className="flex flex-col gap-4 p-5">
        <span className="text-[0.9375rem] font-semibold text-[var(--faint)]">
          Blocos concluídos — últimos 7 dias
        </span>
        <div className="flex h-[150px] items-end justify-between gap-3.5">
          {GHOST_WEEK.map((g) => (
            <div key={g.label} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
              <div
                className="w-full max-w-[44px] rounded-t-[7px] bg-[repeating-linear-gradient(135deg,var(--canvas),var(--canvas)_6px,var(--surface-2)_6px,var(--surface-2)_12px)]"
                style={{ height: `${g.h}px` }}
              />
              <span className="text-xs text-[var(--faint)]">{g.label}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* Centered empty message */}
      <div className="rise flex items-center justify-center px-6 py-8">
        <div className="flex max-w-[440px] flex-col items-center gap-4 text-center">
          <span className="grid h-20 w-20 place-items-center rounded-[22px] border border-[var(--accent-border)] bg-[var(--accent-soft)]">
            <LineChartIcon size={40} strokeWidth={1.8} className="text-[var(--accent)]" />
          </span>
          <div className="flex flex-col gap-2">
            <h2 className="text-[1.375rem] font-bold tracking-[-0.02em]">
              Ainda sem progresso para mostrar
            </h2>
            <p className="text-[0.9375rem] leading-relaxed text-[var(--muted)]">
              Conclua seus primeiros blocos de estudo e o Pulso passa a acompanhar sua precisão,
              ritmo e sequência por aqui.
            </p>
          </div>
          <Link href="/" className="mt-1">
            <Button size="lg">
              <PlayIcon size={17} /> Começar a estudar
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
