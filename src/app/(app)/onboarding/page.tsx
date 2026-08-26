'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { cn } from '@/components/ui/cn';
import { ActivityIcon, ArrowLeftIcon, CheckIcon, ClockIcon } from '@/components/ui/icons';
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

const STEP_META = [
  { title: 'Sua fase', subtitle: 'Onde você está na sua preparação?' },
  { title: 'Ritmo', subtitle: 'Quantas questões por dia é sustentável para você?' },
  { title: 'Foco', subtitle: 'Escolha as grandes áreas que entram no seu ciclo.' },
  { title: 'Fuso horário', subtitle: 'Para alinhar o reinício do seu dia de estudos.' },
] as const;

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
  const isLast = step === STEP_META.length - 1;
  const meta = STEP_META[step];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[color-mix(in_srgb,var(--text)_45%,transparent)] p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) router.push('/');
      }}
    >
      <div
        className="rise flex w-full max-w-[616px] flex-col gap-6 rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-8 shadow-[0_24px_60px_rgba(16,24,40,0.28)] sm:p-10"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: back-to-home + brand + segmented progress */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.push('/')}
            aria-label="Voltar para o início"
            className="group grid h-9 w-9 flex-none place-items-center rounded-full text-[var(--muted)] cursor-pointer transition-[background-color,color] duration-[var(--duration-fast)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
          >
            <ArrowLeftIcon
              size={18}
              className="transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)] group-hover:-translate-x-[2px]"
            />
          </button>
          <span className="grid h-7 w-7 flex-none place-items-center rounded-[8px] bg-[var(--accent)] text-white shadow-[var(--shadow-accent)]">
            <ActivityIcon size={17} strokeWidth={2.6} />
          </span>
          <span className="text-base font-bold tracking-[-0.02em]">Pulso</span>
          <div className="ml-3 flex flex-1 gap-1.5">
            {STEP_META.map((_, i) => (
              <div
                key={i}
                className={cn(
                  'h-[5px] flex-1 origin-left rounded-full bg-[var(--canvas)]',
                  'transition-[background-color,transform] duration-[var(--duration-slow)] ease-[var(--ease-out)]',
                  i <= step && 'bg-[var(--accent)] scale-x-100',
                )}
              />
            ))}
          </div>
        </div>

        {/* Title */}
        <div key={step} className="rise flex flex-col gap-1.5">
          <span className="text-[0.8125rem] font-semibold text-[var(--accent-text)]">
            Passo {step + 1} de {STEP_META.length}
          </span>
          <h1 id="onboarding-title" className="text-[1.625rem] font-bold tracking-[-0.02em]">{meta.title}</h1>
          <p className="text-sm text-[var(--muted)]">{meta.subtitle}</p>
        </div>

        {/* Step body */}
        <div key={`body-${step}`} className="rise">
          {step === 0 && (
            <div className="stagger-children flex flex-col gap-3">
              {JOURNEY_STAGES.map((stage, i) => {
                const selected = journeyStage === stage.value;
                return (
                  <button
                    key={stage.value}
                    type="button"
                    onClick={() => setJourneyStage(stage.value)}
                    style={{ ['--i' as string]: i }}
                    aria-pressed={selected}
                    className={cn(
                      'flex w-full items-start gap-3.5 rounded-[14px] border p-4 text-left cursor-pointer',
                      'transition-[background-color,border-color,transform,box-shadow] duration-[var(--duration-base)] ease-[var(--ease-out)]',
                      'focus-visible:outline-none focus-visible:shadow-[var(--ring)]',
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[var(--shadow-1)]'
                        : 'border-[var(--border-strong)] bg-[var(--surface)] hover:-translate-y-[1px] hover:border-[var(--text)]/20 hover:bg-[var(--surface-2)] hover:shadow-[var(--shadow-1)]',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 grid h-[22px] w-[22px] flex-none place-items-center rounded-full border-2',
                        'transition-[border-color,background-color] duration-[var(--duration-base)]',
                        selected ? 'border-[var(--accent)]' : 'border-[var(--border-strong)]',
                      )}
                    >
                      <span
                        className={cn(
                          'h-[11px] w-[11px] rounded-full transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)]',
                          selected ? 'scale-100 bg-[var(--accent)]' : 'scale-0 bg-[var(--accent)]',
                        )}
                      />
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span
                        className={cn(
                          'text-[0.9375rem] font-semibold transition-colors duration-[var(--duration-fast)]',
                          selected ? 'text-[var(--accent-text)]' : 'text-[var(--text)]',
                        )}
                      >
                        {stage.label}
                      </span>
                      <span className="text-[0.8125rem] leading-snug text-[var(--muted)]">
                        {stage.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {step === 1 && (
            <div className="flex flex-col gap-6 py-2">
              <div className="flex flex-col items-center gap-1 rounded-[16px] border border-[var(--border)] bg-[var(--surface-2)] px-5 py-8">
                <span className="tnum text-[4rem] font-bold leading-none tracking-[-0.04em] text-[var(--accent-text)]">
                  {dailyGoal}
                </span>
                <span className="text-[0.9375rem] font-semibold">questões / dia</span>
                <span className="text-[0.8125rem] text-[var(--muted)]">≈ {Math.round(dailyGoal / 5)} blocos</span>
              </div>
              <div className="flex flex-col gap-2.5">
                <input
                  type="range"
                  min={DAILY_GOAL_MIN}
                  max={DAILY_GOAL_MAX}
                  step={DAILY_GOAL_STEP}
                  value={dailyGoal}
                  onChange={(e) => setDailyGoal(Number(e.target.value))}
                  className="w-full cursor-pointer accent-[var(--accent)]"
                  aria-label="Meta diária de questões"
                />
                <div className="tnum flex justify-between text-xs text-[var(--faint)]">
                  <span>{DAILY_GOAL_MIN}</span>
                  <span>{DAILY_GOAL_MAX}</span>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-wrap gap-2.5 py-2">
              {areas.length === 0 && <p className="text-sm text-[var(--muted)]">Nenhuma área disponível.</p>}
              {areas.map((area) => {
                const selected = focusAreas.includes(area.id);
                return (
                  <button
                    key={area.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setFocusAreas((prev) =>
                        prev.includes(area.id) ? prev.filter((a) => a !== area.id) : [...prev, area.id],
                      )
                    }
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold cursor-pointer',
                      'transition-[background-color,border-color,color,transform,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-out)]',
                      'focus-visible:outline-none focus-visible:shadow-[var(--ring)]',
                      'active:scale-95',
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] shadow-[var(--shadow-1)]'
                        : 'border-[var(--border-strong)] text-[var(--muted)] hover:-translate-y-[1px] hover:border-[var(--text)]/25 hover:bg-[var(--surface-2)] hover:text-[var(--text)] hover:shadow-[var(--shadow-1)]',
                    )}
                  >
                    {selected && (
                      <CheckIcon
                        size={15}
                        strokeWidth={3}
                        className="scale-in text-[var(--accent)]"
                      />
                    )}
                    {area.name}
                  </button>
                );
              })}
            </div>
          )}

          {step === 3 && (
            <div className="flex flex-col gap-3 rounded-[16px] border border-[var(--border)] bg-[var(--surface-2)] p-5">
              <label htmlFor="timezone" className="text-[0.8125rem] font-semibold">
                De onde você estuda?
              </label>
              <select
                id="timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="h-12 w-full cursor-pointer rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-sm outline-none transition-[border-color,box-shadow] duration-[var(--duration-fast)] hover:border-[var(--text)]/25 focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
              <div className="flex items-start gap-2 rounded-[10px] border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3">
                <ClockIcon size={16} className="mt-0.5 flex-none text-[var(--accent-text)]" />
                <span className="text-[0.8125rem] leading-snug text-[var(--accent-text)]">
                  Seu dia reinicia às <b>03:00</b> no horário local.
                </span>
              </div>
              {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between">
          {step > 0 ? (
            <Button variant="ghost" size="lg" onClick={() => setStep((s) => s - 1)}>
              Voltar
            </Button>
          ) : (
            <span />
          )}
          {isLast ? (
            <Button variant="primary" size="lg" onClick={finish} disabled={busy || !journeyStage} className="px-7">
              {busy ? 'Configurando…' : 'Começar'}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="lg"
              onClick={() => setStep((s) => s + 1)}
              disabled={!canAdvance}
              className="px-7"
            >
              Continuar
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
