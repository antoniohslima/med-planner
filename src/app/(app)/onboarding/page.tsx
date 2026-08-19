'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { cn } from '@/components/ui/cn';
import { ArrowRightIcon, CheckIcon } from '@/components/ui/icons';
import { apiGet, apiSend } from '@/lib/api-client';
import {
  DAILY_GOAL_MAX,
  DAILY_GOAL_MIN,
  DAILY_GOAL_STEP,
  JOURNEY_STAGES,
  TIMEZONES,
  collectAreas,
  type AreaOption,
} from '@/lib/study-options';

interface CatalogNode {
  id: string;
  name: string;
  isSubject: boolean;
  children: CatalogNode[];
}

const STEPS = ['You', 'Pace', 'Focus', 'Timezone'] as const;

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [journeyStage, setJourneyStage] = useState<string | null>(null);
  const [dailyGoal, setDailyGoal] = useState(30);
  const [focusAreas, setFocusAreas] = useState<string[]>([]);
  const [timezone, setTimezone] = useState('America/Sao_Paulo');
  const [areas, setAreas] = useState<AreaOption[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const catalog = await apiGet<{ nodes: CatalogNode[] }>('/api/v1/catalog');
        setAreas(collectAreas(catalog.nodes));
      } catch {
        // Catalog is optional at onboarding time.
      }
    }
    void load();
  }, []);

  async function finish() {
    if (!journeyStage) return;
    setBusy(true);
    setError(null);
    try {
      await apiSend('/api/v1/onboarding', 'POST', {
        journey_stage: journeyStage,
        daily_goal: dailyGoal,
        focus_areas: focusAreas,
        timezone,
      });
      router.push('/');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível concluir a configuração');
      setBusy(false);
    }
  }

  const canAdvance = step > 0 || journeyStage !== null;
  const isLast = step === STEPS.length - 1;

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-9rem)] max-w-md flex-col">
      <div className="mb-6 flex items-center gap-2">
        {STEPS.map((label, i) => (
          <div key={label} className="flex-1">
            <div
              className={cn(
                'h-1.5 rounded-full transition-colors duration-300',
                i <= step ? 'bg-[var(--accent)]' : 'bg-[var(--surface-2)]',
              )}
            />
          </div>
        ))}
      </div>

      <div key={step} className="rise flex-1">
        {step === 0 && (
          <StepShell title="Em que fase está sua preparação?" subtitle="Isso define o ritmo do seu plano.">
            <div className="space-y-3">
              {JOURNEY_STAGES.map((stage) => {
                const selected = journeyStage === stage.value;
                return (
                  <button
                    key={stage.value}
                    type="button"
                    onClick={() => setJourneyStage(stage.value)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-[--radius-lg] border p-4 text-left transition-colors',
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-2)]',
                    )}
                  >
                    <span
                      className={cn(
                        'grid h-6 w-6 flex-none place-items-center rounded-full border-2 transition-colors',
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                          : 'border-[var(--border-strong)] text-transparent',
                      )}
                    >
                      <CheckIcon size={14} />
                    </span>
                    <span>
                      <span className="block font-medium">{stage.label}</span>
                      <span className="block text-sm text-[var(--muted)]">{stage.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </StepShell>
        )}

        {step === 1 && (
          <StepShell title="Quantas questões por dia?" subtitle="Você pode alterar isso a qualquer momento.">
            <Card className="p-5">
              <div className="text-center">
                <span className="tnum text-4xl font-bold">{dailyGoal}</span>
                <span className="ml-2 text-sm text-[var(--muted)]">questões / dia</span>
                <p className="mt-1 text-xs text-[var(--faint)]">≈ {Math.round(dailyGoal / 5)} blocos</p>
              </div>
              <input
                type="range"
                min={DAILY_GOAL_MIN}
                max={DAILY_GOAL_MAX}
                step={DAILY_GOAL_STEP}
                value={dailyGoal}
                onChange={(e) => setDailyGoal(Number(e.target.value))}
                className="mt-5 w-full accent-[var(--accent)]"
              />
            </Card>
          </StepShell>
        )}

        {step === 2 && (
          <StepShell
            title="Alguma área para priorizar?"
            subtitle="Opcional — áreas de foco recebem 1,5× de prioridade."
          >
            <div className="flex flex-wrap gap-2">
              {areas.length === 0 && <p className="text-sm text-[var(--muted)]">Nenhuma área disponível.</p>}
              {areas.map((area) => {
                const selected = focusAreas.includes(area.id);
                return (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() =>
                      setFocusAreas((prev) =>
                        prev.includes(area.id) ? prev.filter((a) => a !== area.id) : [...prev, area.id],
                      )
                    }
                    className={cn(
                      'rounded-full border px-3.5 py-2 text-sm font-medium transition-colors',
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'border-[var(--border-strong)] text-[var(--muted)] hover:bg-[var(--surface-2)]',
                    )}
                  >
                    {area.name}
                  </button>
                );
              })}
            </div>
          </StepShell>
        )}

        {step === 3 && (
          <StepShell title="De onde você estuda?" subtitle="Seu dia reinicia às 03:00 no horário local.">
            <Card className="p-5">
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="h-11 w-full rounded-[--radius-md] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm outline-none focus:border-[var(--accent)]"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </Card>
            {error && <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
          </StepShell>
        )}
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        {step > 0 ? (
          <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>
            Voltar
          </Button>
        ) : (
          <span />
        )}
        {isLast ? (
          <Button onClick={finish} disabled={busy || !journeyStage} size="lg">
            {busy ? 'Configurando…' : 'Começar'}
          </Button>
        ) : (
          <Button onClick={() => setStep((s) => s + 1)} disabled={!canAdvance} size="lg">
            Continuar <ArrowRightIcon size={18} />
          </Button>
        )}
      </div>
    </div>
  );
}

function StepShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <p className="mt-1.5 text-sm text-[var(--muted)]">{subtitle}</p>
      <div className="mt-6">{children}</div>
    </div>
  );
}
