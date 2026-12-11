'use client';

import { useEffect, useRef, useState } from 'react';

import { Toggle } from '@/components/ui/Toggle';
import { cn } from '@/components/ui/cn';
import { GamepadIcon, NoteIcon } from '@/components/ui/icons';
import {
  FONT_SCALE_STEPS,
  SESSION_CONTROL_ACTIONS,
  gamepadButtonLabel,
  type SessionControlAction,
  type SessionPreferences,
} from '@/lib/session-preferences';
import type { ThemeMode } from '@/lib/theme';

type SettingsTab = 'display' | 'tools' | 'shortcuts';

const TABS: { id: SettingsTab; label: string }[] = [
  { id: 'display', label: 'Exibição' },
  { id: 'tools', label: 'Ferramentas' },
  { id: 'shortcuts', label: 'Atalhos' },
];

const KEYBOARD_SHORTCUTS: { keys: string; action: string }[] = [
  { keys: '1 – 5', action: 'Escolher alternativa' },
  { keys: '↑ ↓', action: 'Navegar entre alternativas' },
  { keys: 'Enter', action: 'Responder' },
  { keys: '←', action: 'Errei (após responder)' },
  { keys: '→', action: 'Acertei (após responder)' },
  { keys: '↓', action: 'Chutei (após responder)' },
  { keys: 'P', action: 'Pausar / continuar' },
];

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] py-3 last:border-b-0">
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-[var(--text)]">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-[var(--muted)]">{hint}</span>}
      </span>
      <span className="flex flex-none items-center gap-2">{children}</span>
    </div>
  );
}

export function SessionSettingsPanel({
  preferences,
  onChange,
  themeMode,
  onThemeModeChange,
  onOpenNotes,
  gamepadName,
}: {
  preferences: SessionPreferences;
  onChange: (next: SessionPreferences) => void;
  themeMode: ThemeMode;
  onThemeModeChange: (mode: ThemeMode) => void;
  onOpenNotes: () => void;
  gamepadName: string | null;
}) {
  const [tab, setTab] = useState<SettingsTab>('display');
  const [capturing, setCapturing] = useState<SessionControlAction | null>(null);
  const captureFrameRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (captureFrameRef.current !== null) {
        cancelAnimationFrame(captureFrameRef.current);
      }
    };
  }, []);

  function update(patch: Partial<SessionPreferences>) {
    onChange({ ...preferences, ...patch });
  }

  function stepFontScale(direction: 1 | -1) {
    const index = FONT_SCALE_STEPS.indexOf(preferences.fontScale);
    const next = FONT_SCALE_STEPS[
      Math.min(FONT_SCALE_STEPS.length - 1, Math.max(0, index + direction))
    ];
    update({ fontScale: next });
  }

  function startCapture(action: SessionControlAction) {
    setCapturing(action);
    const pressedAtStart = new Set<number>();
    const poll = () => {
      const gamepads = navigator.getGamepads?.() ?? [];
      const gamepad = [...gamepads].find((entry) => entry !== null) ?? null;
      if (gamepad) {
        for (let index = 0; index < gamepad.buttons.length; index += 1) {
          if (gamepad.buttons[index].pressed && !pressedAtStart.has(index)) {
            onChange({
              ...preferences,
              gamepadMapping: { ...preferences.gamepadMapping, [action]: index },
            });
            setCapturing(null);
            captureFrameRef.current = null;
            return;
          }
        }
      }
      captureFrameRef.current = requestAnimationFrame(poll);
    };
    const initial = [...(navigator.getGamepads?.() ?? [])].find(
      (entry) => entry !== null,
    );
    initial?.buttons.forEach((button, index) => {
      if (button.pressed) pressedAtStart.add(index);
    });
    captureFrameRef.current = requestAnimationFrame(poll);
  }

  function cancelCapture() {
    if (captureFrameRef.current !== null) {
      cancelAnimationFrame(captureFrameRef.current);
      captureFrameRef.current = null;
    }
    setCapturing(null);
  }

  return (
    <section
      aria-label="Configurações da sessão"
      className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-2)]"
    >
      <div className="grid grid-cols-3 gap-1 bg-[var(--surface-2)] p-1" role="tablist">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            onClick={() => setTab(entry.id)}
            className={cn(
              'cursor-pointer rounded-[8px] px-2 py-2 text-sm font-bold transition-colors',
              tab === entry.id
                ? 'bg-[var(--accent-strong)] text-[var(--accent-contrast)] shadow-[var(--shadow-1)]'
                : 'text-[var(--muted)] hover:text-[var(--text)]',
            )}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <div className="px-4 py-1">
        {tab === 'display' && (
          <>
            <Row label="Tamanho da fonte">
              <button
                type="button"
                aria-label="Diminuir fonte"
                onClick={() => stepFontScale(-1)}
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] font-bold text-[var(--text)]"
              >
                −
              </button>
              <span className="text-sm font-bold text-[var(--text)]">aA</span>
              <button
                type="button"
                aria-label="Aumentar fonte"
                onClick={() => stepFontScale(1)}
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] font-bold text-[var(--text)]"
              >
                +
              </button>
            </Row>
            <Row label="Tema">
              <select
                value={themeMode}
                onChange={(event) => onThemeModeChange(event.target.value as ThemeMode)}
                className="h-9 cursor-pointer rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-sm font-semibold text-[var(--text)]"
              >
                <option value="auto">Automático</option>
                <option value="light">Claro</option>
                <option value="dark">Escuro</option>
              </select>
            </Row>
            <Row label="Cronômetro">
              <Toggle
                checked={preferences.showTimer}
                onCheckedChange={(next) => update({ showTimer: next })}
                label="Mostrar cronômetro"
              />
            </Row>
            <Row label="Contador de questões">
              <Toggle
                checked={preferences.showCounter}
                onCheckedChange={(next) => update({ showCounter: next })}
                label="Mostrar contador de questões"
              />
            </Row>
          </>
        )}
        {tab === 'tools' && (
          <>
            <Row label="Marca-texto" hint="Selecione um trecho para marcar com cor">
              <Toggle
                checked={preferences.highlightEnabled}
                onCheckedChange={(next) => update({ highlightEnabled: next })}
                label="Ativar marca-texto"
              />
            </Row>
            <Row label="Pomodoro" hint="Ciclos de foco e pausa durante a sessão">
              <Toggle
                checked={preferences.pomodoroEnabled}
                onCheckedChange={(next) => update({ pomodoroEnabled: next })}
                label="Ativar Pomodoro"
              />
            </Row>
            {preferences.pomodoroEnabled && (
              <Row label="Ciclo (foco / pausa)">
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={preferences.pomodoroFocusMinutes}
                  onChange={(event) =>
                    update({
                      pomodoroFocusMinutes: Math.min(
                        120,
                        Math.max(1, Number(event.target.value) || 25),
                      ),
                    })
                  }
                  aria-label="Minutos de foco"
                  className="tnum h-9 w-16 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-center text-sm font-semibold text-[var(--text)]"
                />
                <span className="text-sm text-[var(--muted)]">/</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={preferences.pomodoroBreakMinutes}
                  onChange={(event) =>
                    update({
                      pomodoroBreakMinutes: Math.min(
                        60,
                        Math.max(1, Number(event.target.value) || 5),
                      ),
                    })
                  }
                  aria-label="Minutos de pausa"
                  className="tnum h-9 w-16 rounded-[8px] border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-center text-sm font-semibold text-[var(--text)]"
                />
                <span className="text-xs text-[var(--muted)]">min</span>
              </Row>
            )}
            <Row label="Caderno de anotações" hint="Notas desta questão e das anteriores">
              <button
                type="button"
                onClick={onOpenNotes}
                className="flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-sm font-semibold text-[var(--text)]"
              >
                <NoteIcon size={15} />
                Abrir
              </button>
            </Row>
            <Row
              label="Controle de videogame"
              hint={
                gamepadName
                  ? `Conectado: ${gamepadName}`
                  : 'Nenhum controle conectado — conecte e aperte um botão'
              }
            >
              <GamepadIcon size={18} className="text-[var(--muted)]" />
              <Toggle
                checked={preferences.gamepadEnabled}
                onCheckedChange={(next) => update({ gamepadEnabled: next })}
                label="Ativar controle de videogame"
              />
            </Row>
          </>
        )}
        {tab === 'shortcuts' && (
          <>
            {KEYBOARD_SHORTCUTS.map((shortcut) => (
              <Row key={`${shortcut.keys}-${shortcut.action}`} label={shortcut.action}>
                <span className="rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 py-1 text-xs font-bold text-[var(--text)]">
                  {shortcut.keys}
                </span>
              </Row>
            ))}
            <p className="py-3 text-xs leading-relaxed text-[var(--muted)]">
              Botões do controle — toque numa ação e aperte o botão que quer usar.
              {gamepadName
                ? ` Controle conectado: ${gamepadName}.`
                : ' Nenhum controle conectado no momento.'}
            </p>
            {SESSION_CONTROL_ACTIONS.map((action) => (
              <Row key={action.id} label={action.label}>
                {capturing === action.id ? (
                  <>
                    <span className="text-xs font-bold text-[var(--accent-text)]">
                      Aperte um botão…
                    </span>
                    <button
                      type="button"
                      onClick={cancelCapture}
                      className="cursor-pointer rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)]"
                    >
                      Cancelar
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => startCapture(action.id)}
                    className="cursor-pointer rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-bold text-[var(--text)]"
                  >
                    {gamepadButtonLabel(preferences.gamepadMapping[action.id])}
                  </button>
                )}
              </Row>
            ))}
          </>
        )}
      </div>
    </section>
  );
}

export function PomodoroChip({
  focusMinutes,
  breakMinutes,
}: {
  focusMinutes: number;
  breakMinutes: number;
}) {
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [remainingSeconds, setRemainingSeconds] = useState(focusMinutes * 60);
  const [running, setRunning] = useState(false);
  const cycleKey = `${focusMinutes}-${breakMinutes}`;
  const [lastCycleKey, setLastCycleKey] = useState(cycleKey);
  if (cycleKey !== lastCycleKey) {
    setLastCycleKey(cycleKey);
    setPhase('focus');
    setRemainingSeconds(focusMinutes * 60);
    setRunning(false);
  }

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      setRemainingSeconds((current) => {
        if (current > 1) return current - 1;
        setPhase((currentPhase) => (currentPhase === 'focus' ? 'break' : 'focus'));
        return (phase === 'focus' ? breakMinutes : focusMinutes) * 60;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [running, phase, focusMinutes, breakMinutes]);

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  return (
    <span className="flex items-center gap-2 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-sm font-semibold text-[var(--accent-text)]">
      <span>{phase === 'focus' ? 'Foco' : 'Pausa'}</span>
      <span className="tnum">
        {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
      </span>
      <button
        type="button"
        onClick={() => setRunning((current) => !current)}
        className="cursor-pointer font-bold text-[var(--accent-text)]"
      >
        {running ? 'Pausar' : 'Iniciar'}
      </button>
      <button
        type="button"
        onClick={() => {
          setRunning(false);
          setPhase('focus');
          setRemainingSeconds(focusMinutes * 60);
        }}
        className="cursor-pointer font-bold text-[var(--accent-text)]"
      >
        Zerar
      </button>
    </span>
  );
}
