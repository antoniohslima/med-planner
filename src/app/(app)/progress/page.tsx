'use client';

import { useEffect, useState } from 'react';

import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { StudyChart } from '@/components/ui/StudyChart';
import { cn } from '@/components/ui/cn';
import { AlertIcon, ChevronDownIcon, ClockIcon } from '@/components/ui/icons';
import { apiGet } from '@/lib/api-client';

type ReviewStatus = 'onTrack' | 'overdue' | 'mandatory';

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

interface Overview {
  areas: AreaView[];
  totalActiveSubjects: number;
  dailyGoalBlocks: number;
  estimatedCycleDays: number;
  alerts: string[];
}

interface DayHistory {
  date: string;
  blocksReviewed: number;
}

const statusTone: Record<ReviewStatus, 'success' | 'warning' | 'danger'> = {
  onTrack: 'success',
  overdue: 'warning',
  mandatory: 'danger',
};
const statusLabel: Record<ReviewStatus, string> = {
  onTrack: 'Em dia',
  overdue: 'Atrasado',
  mandatory: 'Urgente',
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
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Falha ao carregar progresso');
      }
    }
    void load();
  }, []);

  if (error) return <Card className="p-5 text-sm text-[var(--danger)]">{error}</Card>;
  if (!data) return <div className="h-64 animate-pulse rounded-[--radius-lg] bg-[var(--surface-2)]" />;

  if (data.totalActiveSubjects === 0) {
    return (
      <Card className="p-8 text-center text-sm text-[var(--muted)]">
        Nenhum progresso ainda. Ative assuntos e revise alguns blocos para ver sua cobertura aqui.
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold tracking-tight">Progresso</h1>

      {history.length > 0 && (
        <Card className="p-5">
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-[var(--faint)]">
            Últimos 7 dias
          </p>
          <StudyChart days={history} />
        </Card>
      )}

      <Card className="flex items-center gap-4 p-5">
        <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]">
          <ClockIcon size={22} />
        </span>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Revisando <strong className="text-[var(--text)]">{data.totalActiveSubjects}</strong> assuntos
          a <strong className="text-[var(--text)]">{data.dailyGoalBlocks}</strong> blocos/dia — um ciclo completo leva cerca de{' '}
          <strong className="tnum text-[var(--text)]">{data.estimatedCycleDays}</strong> dias.
        </p>
      </Card>

      {data.alerts.length > 0 && (
        <Card className="border-[var(--warning)] bg-[var(--warning-soft)] p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--warning)]">
            <AlertIcon size={18} /> Atenção necessária
          </div>
          <ul className="mt-2 space-y-1 text-sm text-[var(--muted)]">
            {data.alerts.map((alert) => (
              <li key={alert}>{alert}</li>
            ))}
          </ul>
        </Card>
      )}

      <div className="space-y-3">
        {data.areas.map((area) => {
          const expanded = open === area.areaId;
          return (
            <Card key={area.areaId} className="overflow-hidden">
              <button
                type="button"
                onClick={() => setOpen(expanded ? null : area.areaId)}
                className="w-full p-4 text-left"
                aria-expanded={expanded}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">{area.name}</span>
                  <span className="flex items-center gap-2">
                    <span className="tnum text-sm font-semibold">
                      {Math.round(area.effectiveAccuracy * 100)}%
                    </span>
                    <ChevronDownIcon
                      size={18}
                      className={cn(
                        'text-[var(--faint)] transition-transform duration-200',
                        expanded && 'rotate-180',
                      )}
                    />
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <ProgressBar
                    value={area.effectiveAccuracy * 100}
                    aria-label={`${area.name} accuracy`}
                  />
                  <span className="tnum flex-none text-xs text-[var(--faint)]">
                    {area.reviewedCount}/{area.subjectCount}
                  </span>
                </div>
              </button>

              {expanded && (
                <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                  {area.subjects.map((subject) => (
                    <li
                      key={subject.subjectId}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm">{subject.name}</span>
                        <span className="tnum mt-0.5 block text-xs text-[var(--faint)]">
                          {Math.round(subject.effectiveAccuracy * 100)}% ·{' '}
                          {subject.reviewCount} revisões
                          {subject.daysSinceReview !== null && ` · ${subject.daysSinceReview}d atrás`}
                        </span>
                      </span>
                      <Badge tone={statusTone[subject.reviewStatus]}>
                        {statusLabel[subject.reviewStatus]}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
