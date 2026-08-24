'use client';

import { useEffect, useState } from 'react';

import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/components/ui/cn';
import { CheckIcon } from '@/components/ui/icons';
import { apiGet, apiSend } from '@/lib/api-client';
import {
  DAILY_GOAL_MAX,
  DAILY_GOAL_MIN,
  DAILY_GOAL_STEP,
  TIMEZONES,
  collectAreas,
  type AreaOption,
} from '@/lib/study-options';

interface Preferences {
  dailyGoal: number;
  focusAreas: string[];
  journeyStage: string | null;
}

interface CatalogNode {
  id: string;
  name: string;
  isSubject: boolean;
  children: CatalogNode[];
}

export default function PreferencesPage() {
  const [dailyGoal, setDailyGoal] = useState(30);
  const [focusAreas, setFocusAreas] = useState<string[]>([]);
  const [timezone, setTimezone] = useState('America/Sao_Paulo');
  const [areas, setAreas] = useState<AreaOption[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [me, catalog] = await Promise.all([
          apiGet<{ preferences: Preferences | null; user: { timezone: string | null } }>('/api/v1/me'),
          apiGet<{ nodes: CatalogNode[] }>('/api/v1/catalog'),
        ]);
        if (me.preferences) {
          setDailyGoal(me.preferences.dailyGoal);
          setFocusAreas(me.preferences.focusAreas);
        }
        if (me.user.timezone) setTimezone(me.user.timezone);
        setAreas(collectAreas(catalog.nodes));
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
        focus_areas: focusAreas,
        timezone,
      });
      setStatus('saved');
      setTimeout(() => setStatus('idle'), 2000);
    } catch {
      setStatus('error');
    }
  }

  function toggleArea(id: string) {
    setFocusAreas((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]));
  }

  const areaName = (id: string) => areas.find((a) => a.id === id)?.name ?? id;

  if (loading)
    return <div className="shimmer mx-auto h-72 max-w-[720px] rounded-[var(--radius-lg)]" />;

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-[-0.02em]">Ajustes</h1>

      <Card className="p-5">
        <div className="flex items-baseline justify-between">
          <label htmlFor="daily-goal" className="text-sm font-medium">
            Meta diária
          </label>
          <span className="tnum text-sm text-[var(--muted)]">
            <strong className="text-[var(--text)]">{dailyGoal}</strong> questões ·{' '}
            {Math.round(dailyGoal / 5)} blocos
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
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Áreas de foco</span>
          <Button variant="secondary" size="sm" onClick={() => setPickerOpen(true)}>
            Escolher
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {focusAreas.length === 0 ? (
            <span className="text-sm text-[var(--muted)]">
              Nenhuma — a prioridade distribui os assuntos igualmente.
            </span>
          ) : (
            focusAreas.map((id) => (
              <Badge key={id} tone="accent">
                {areaName(id)}
              </Badge>
            ))
          )}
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

      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Áreas de foco"
        footer={<Button onClick={() => setPickerOpen(false)}>Concluído</Button>}
      >
        <p className="mb-3 text-sm text-[var(--muted)]">
          Assuntos nas áreas de foco recebem 1,5× de prioridade.
        </p>
        <ul className="space-y-1">
          {areas.map((area) => {
            const selected = focusAreas.includes(area.id);
            return (
              <li key={area.id}>
                <button
                  type="button"
                  onClick={() => toggleArea(area.id)}
                  aria-pressed={selected}
                  className="group flex w-full items-center gap-3 rounded-[var(--radius-md)] px-2 py-2.5 text-left text-sm cursor-pointer transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:bg-[var(--surface-2)]"
                >
                  <span
                    className={cn(
                      'grid h-5 w-5 flex-none place-items-center rounded-[6px] border transition-[background-color,border-color,transform] duration-[var(--duration-base)] ease-[var(--ease-out)]',
                      selected
                        ? 'scale-100 border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'border-[var(--border-strong)] text-transparent group-hover:border-[var(--muted)]',
                    )}
                  >
                    <CheckIcon
                      size={14}
                      strokeWidth={3}
                      className={cn(
                        'transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)]',
                        selected ? 'scale-100' : 'scale-0',
                      )}
                    />
                  </span>
                  {area.name}
                </button>
              </li>
            );
          })}
        </ul>
      </Modal>
    </div>
  );
}
