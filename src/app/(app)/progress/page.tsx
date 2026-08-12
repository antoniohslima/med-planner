'use client';

import { useEffect, useState } from 'react';

import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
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

const statusTone: Record<ReviewStatus, 'success' | 'warning' | 'danger'> = {
  onTrack: 'success',
  overdue: 'warning',
  mandatory: 'danger',
};
const statusLabel: Record<ReviewStatus, string> = {
  onTrack: 'On track',
  overdue: 'Overdue',
  mandatory: 'Due now',
};

export default function ProgressPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        setData(await apiGet<Overview>('/api/v1/progress'));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load progress');
      }
    }
    void load();
  }, []);

  if (error) return <Card className="p-5 text-sm text-[var(--danger)]">{error}</Card>;
  if (!data) return <div className="h-64 animate-pulse rounded-[--radius-lg] bg-[var(--surface-2)]" />;

  if (data.totalActiveSubjects === 0) {
    return (
      <Card className="p-8 text-center text-sm text-[var(--muted)]">
        No progress yet. Activate subjects and review a few blocks to see your coverage here.
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold tracking-tight">Progress</h1>

      <Card className="flex items-center gap-4 p-5">
        <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]">
          <ClockIcon size={22} />
        </span>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Reviewing <strong className="text-[var(--text)]">{data.totalActiveSubjects}</strong> subjects
          at <strong className="text-[var(--text)]">{data.dailyGoalBlocks}</strong> blocks/day — a full
          cycle takes about{' '}
          <strong className="tnum text-[var(--text)]">{data.estimatedCycleDays}</strong> days.
        </p>
      </Card>

      {data.alerts.length > 0 && (
        <Card className="border-[var(--warning)] bg-[var(--warning-soft)] p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--warning)]">
            <AlertIcon size={18} /> Needs attention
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
                          {subject.reviewCount} reviews
                          {subject.daysSinceReview !== null && ` · ${subject.daysSinceReview}d ago`}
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
