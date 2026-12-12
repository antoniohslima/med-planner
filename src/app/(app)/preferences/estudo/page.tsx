'use client';

import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CheckIcon, MoonIcon, SunIcon } from '@/components/ui/icons';
import { useThemePreference } from '@/components/ui/ThemeToggle';
import { apiGet, apiSend } from '@/lib/api-client';
import { SettingsHeader } from '../SettingsChrome';
import {
  DAILY_GOAL_MAX,
  DAILY_GOAL_MIN,
  DAILY_GOAL_STEP,
  TIMEZONES,
} from '@/lib/study-options';
import { ACCENTS, type ThemeMode } from '@/lib/theme';

interface Preferences {
  dailyGoal: number;
  focusAreas: string[];
  journeyStage: string | null;
  reminderEnabled: boolean;
  reminderTime: string | null;
}

export default function PreferencesPage() {
  const [dailyGoal, setDailyGoal] = useState(30);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState('07:00');
  const [notificationPermission, setNotificationPermission] = useState<string>('default');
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
        if (me.preferences) {
          setDailyGoal(me.preferences.dailyGoal);
          setReminderEnabled(me.preferences.reminderEnabled ?? false);
          if (me.preferences.reminderTime) setReminderTime(me.preferences.reminderTime);
        }
        if ('Notification' in window) setNotificationPermission(Notification.permission);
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
        reminder_enabled: reminderEnabled,
        reminder_time: reminderEnabled ? reminderTime : null,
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
      <SettingsHeader
        title="Preferências de estudo"
        subtitle="Tema, lembretes, ritmo diário e revisões do seu jeito."
      />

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

      <Card className="flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col">
            <label htmlFor="reminder-enabled" className="text-sm font-medium">
              Lembrete diário
            </label>
            <span className="text-xs text-[var(--muted)]">
              Notificação no navegador no horário que você escolher.
            </span>
          </div>
          <input
            id="reminder-enabled"
            type="checkbox"
            checked={reminderEnabled}
            onChange={(e) => setReminderEnabled(e.target.checked)}
            className="h-5 w-5 cursor-pointer accent-[var(--accent)]"
          />
        </div>
        {reminderEnabled && (
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="time"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
              className="h-11 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm outline-none focus:border-[var(--accent)] focus:shadow-[var(--ring)]"
              aria-label="Horário do lembrete"
            />
            {notificationPermission !== 'granted' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  if ('Notification' in window) {
                    setNotificationPermission(await Notification.requestPermission());
                  }
                }}
              >
                Permitir notificações
              </Button>
            )}
            {notificationPermission === 'granted' && (
              <span className="text-xs font-medium text-[var(--success-text)]">
                Notificações permitidas neste navegador
              </span>
            )}
            {notificationPermission === 'denied' && (
              <span className="text-xs text-[var(--danger)]">
                Notificações bloqueadas no navegador — libere nas configurações do site.
              </span>
            )}
          </div>
        )}
        <p className="text-xs leading-relaxed text-[var(--muted)]">
          O lembrete aparece enquanto o Pulso estiver aberto no navegador. Notificação com o
          site fechado exige push de verdade, que entra numa próxima etapa.
        </p>
      </Card>

      <AppearanceCard />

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

const THEME_MODES: { id: ThemeMode; label: string; description: string }[] = [
  { id: 'auto', label: 'Automático', description: 'Claro das 6h às 18h, escuro das 18h às 6h' },
  { id: 'light', label: 'Sempre claro', description: 'Modo claro o tempo todo' },
  { id: 'dark', label: 'Sempre escuro', description: 'Modo escuro o tempo todo' },
];

function AppearanceCard() {
  const { mode, accent, effective, setMode, setAccent } = useThemePreference();
  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">Aparência</span>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
          {effective === 'light' ? <SunIcon size={15} /> : <MoonIcon size={15} />}
          {effective === 'light' ? 'Modo claro agora' : 'Modo escuro agora'}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        {THEME_MODES.map((option) => {
          const selected = mode === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setMode(option.id)}
              className={
                selected
                  ? 'flex w-full items-center justify-between gap-3 rounded-[10px] border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:shadow-[var(--ring)]'
                  : 'flex w-full items-center justify-between gap-3 rounded-[10px] border border-[var(--border-strong)] px-3.5 py-2.5 text-left cursor-pointer transition-colors hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]'
              }
            >
              <span className="flex flex-col">
                <span className={selected ? 'text-sm font-semibold text-[var(--accent-text)]' : 'text-sm font-semibold'}>
                  {option.label}
                </span>
                <span className="text-xs text-[var(--muted)]">{option.description}</span>
              </span>
              {selected && <CheckIcon size={16} strokeWidth={3} className="text-[var(--accent)]" />}
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-4">
        <span className="text-[0.8125rem] font-medium">Cor de destaque</span>
        <div className="flex flex-wrap gap-2">
          {ACCENTS.map((option) => {
            const selected = accent === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setAccent(option.id)}
                className={
                  selected
                    ? 'inline-flex items-center gap-2 rounded-full border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1.5 text-[0.8125rem] font-semibold text-[var(--accent-text)] cursor-pointer focus-visible:outline-none focus-visible:shadow-[var(--ring)]'
                    : 'inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] px-3 py-1.5 text-[0.8125rem] font-medium text-[var(--muted)] cursor-pointer transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]'
                }
              >
                <span
                  className="h-3.5 w-3.5 rounded-full"
                  style={{ background: option.swatch }}
                />
                {option.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs leading-relaxed text-[var(--muted)]">
          A cor de destaque muda em toda a página — botões, corações de incidência e o traço
          de ECG — com versão clara e versão escura.
        </p>
      </div>
    </Card>
  );
}
