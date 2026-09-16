'use client';

import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CheckIcon } from '@/components/ui/icons';
import { apiGet, apiSend } from '@/lib/api-client';
import {
  DAILY_GOAL_MAX,
  DAILY_GOAL_MIN,
  DAILY_GOAL_STEP,
  TIMEZONES,
} from '@/lib/study-options';

interface Preferences {
  dailyGoal: number;
  focusAreas: string[];
  journeyStage: string | null;
}

export default function PreferencesPage() {
  const [dailyGoal, setDailyGoal] = useState(30);
  const [timezone, setTimezone] = useState('America/Sao_Paulo');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const me = await apiGet<{
          preferences: Preferences | null;
          user: { timezone: string | null };
        }>('/api/v1/me');
        if (me.preferences) setDailyGoal(me.preferences.dailyGoal);
        if (me.user.timezone) setTimezone(me.user.timezone);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  async function save() {
    setStatus('saving');
    try {
      await apiSend('/api/v1/me/preferences', 'PATCH', {
        daily_goal: dailyGoal,
        timezone,
      });
      setStatus('saved');
      setTimeout(() => setStatus('idle'), 2000);
    } catch {
      setStatus('error');
    }
  }

  if (loading)
    return <div className="shimmer h-72 w-full max-w-[720px] rounded-[var(--radius-lg)]" />;

  return (
    <div className="flex w-full max-w-[720px] flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-[-0.02em]">Ajustes</h1>

      <Card className="p-5">
        <div className="flex items-baseline justify-between">
          <label htmlFor="daily-goal" className="text-sm font-medium">
            Meta diária
          </label>
          <span className="tnum text-sm text-[var(--muted)]">
            <strong className="text-[var(--text)]">{dailyGoal}</strong> questões
          </span>
        </div>
        <input
          id="daily-goal"
          type="range"
          min={DAILY_GOAL_MIN}
          max={DAILY_GOAL_MAX}
          step={DAILY_GOAL_STEP}
          value={dailyGoal}
          onChange={(e) => setDailyGoal(Number(e.target.value))}
          className="mt-4 w-full cursor-pointer accent-[var(--accent)]"
        />
        <div className="mt-1 flex justify-between text-xs text-[var(--faint)]">
          <span>{DAILY_GOAL_MIN}</span>
          <span>{DAILY_GOAL_MAX}</span>
        </div>
      </Card>

      <Card className="p-5">
        <label htmlFor="timezone" className="text-sm font-medium">
          Fuso horário
        </label>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Seu dia de estudos reinicia às 03:00 no horário local.
        </p>
        <select
          id="timezone"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          className="mt-3 h-11 w-full cursor-pointer rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm outline-none transition-[border-color,box-shadow] duration-[var(--duration-fast)] hover:border-[var(--text)]/25 focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
        >
          {TIMEZONES.map((tz) => (
            <option key={tz.value} value={tz.value}>
              {tz.label}
            </option>
          ))}
        </select>
      </Card>

      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={status === 'saving'}>
          {status === 'saving' ? 'Salvando…' : 'Salvar'}
        </Button>
        {status === 'saved' && (
          <span className="rise-sm inline-flex items-center gap-1.5 text-sm font-medium text-[var(--success-text)]">
            <CheckIcon size={16} strokeWidth={3} /> Salvo
          </span>
        )}
        {status === 'error' && (
          <span className="rise-sm text-sm text-[var(--danger)]">Não foi possível salvar</span>
        )}
      </div>

    </div>
  );
}
