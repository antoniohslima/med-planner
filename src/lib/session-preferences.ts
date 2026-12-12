export type SessionControlAction =
  | 'confirm'
  | 'alternativePrev'
  | 'alternativeNext'
  | 'wrong'
  | 'correct'
  | 'guessed'
  | 'pause';

export const SESSION_CONTROL_ACTIONS: { id: SessionControlAction; label: string }[] = [
  { id: 'confirm', label: 'Responder / confirmar' },
  { id: 'alternativePrev', label: 'Alternativa anterior' },
  { id: 'alternativeNext', label: 'Próxima alternativa' },
  { id: 'wrong', label: 'Errei' },
  { id: 'correct', label: 'Acertei' },
  { id: 'guessed', label: 'Chutei' },
  { id: 'pause', label: 'Pausar / continuar' },
];

export const DEFAULT_GAMEPAD_MAPPING: Record<SessionControlAction, number> = {
  confirm: 0,
  alternativePrev: 12,
  alternativeNext: 13,
  wrong: 1,
  correct: 3,
  guessed: 2,
  pause: 9,
};

export const GAMEPAD_BUTTON_LABELS: Record<number, string> = {
  0: '✕ / A',
  1: '○ / B',
  2: '□ / X',
  3: '△ / Y',
  4: 'L1 / LB',
  5: 'R1 / RB',
  6: 'L2 / LT',
  7: 'R2 / RT',
  8: 'Share / View',
  9: 'Options / Menu',
  10: 'L3',
  11: 'R3',
  12: 'Seta ↑',
  13: 'Seta ↓',
  14: 'Seta ←',
  15: 'Seta →',
  16: 'PS / Xbox',
};

export function gamepadButtonLabel(buttonIndex: number): string {
  return GAMEPAD_BUTTON_LABELS[buttonIndex] ?? `Botão ${buttonIndex}`;
}

export interface SessionPreferences {
  fontScale: number;
  showTimer: boolean;
  showCounter: boolean;
  highlightEnabled: boolean;
  pomodoroEnabled: boolean;
  pomodoroFocusMinutes: number;
  pomodoroBreakMinutes: number;
  gamepadEnabled: boolean;
  gamepadMapping: Record<SessionControlAction, number>;
}

export const DEFAULT_SESSION_PREFERENCES: SessionPreferences = {
  fontScale: 1,
  showTimer: true,
  showCounter: true,
  highlightEnabled: true,
  pomodoroEnabled: false,
  pomodoroFocusMinutes: 25,
  pomodoroBreakMinutes: 5,
  gamepadEnabled: true,
  gamepadMapping: { ...DEFAULT_GAMEPAD_MAPPING },
};

export const SESSION_PREFERENCES_STORAGE_KEY = 'pulso-session-preferences';

export const FONT_SCALE_STEPS = [0.875, 1, 1.125, 1.25];

function clampMinutes(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(120, Math.max(1, Math.round(value)));
}

export function parseSessionPreferences(raw: string | null): SessionPreferences {
  if (!raw) return { ...DEFAULT_SESSION_PREFERENCES };
  try {
    const parsed = JSON.parse(raw) as Partial<SessionPreferences>;
    const mapping = { ...DEFAULT_GAMEPAD_MAPPING };
    if (parsed.gamepadMapping && typeof parsed.gamepadMapping === 'object') {
      for (const { id } of SESSION_CONTROL_ACTIONS) {
        const value = parsed.gamepadMapping[id];
        if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 31) {
          mapping[id] = value;
        }
      }
    }
    return {
      fontScale: FONT_SCALE_STEPS.includes(parsed.fontScale as number)
        ? (parsed.fontScale as number)
        : DEFAULT_SESSION_PREFERENCES.fontScale,
      showTimer: parsed.showTimer !== false,
      showCounter: parsed.showCounter !== false,
      highlightEnabled: parsed.highlightEnabled !== false,
      pomodoroEnabled: parsed.pomodoroEnabled === true,
      pomodoroFocusMinutes: clampMinutes(
        parsed.pomodoroFocusMinutes,
        DEFAULT_SESSION_PREFERENCES.pomodoroFocusMinutes,
      ),
      pomodoroBreakMinutes: clampMinutes(
        parsed.pomodoroBreakMinutes,
        DEFAULT_SESSION_PREFERENCES.pomodoroBreakMinutes,
      ),
      gamepadEnabled: parsed.gamepadEnabled !== false,
      gamepadMapping: mapping,
    };
  } catch {
    return { ...DEFAULT_SESSION_PREFERENCES };
  }
}

export function readSessionPreferences(): SessionPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_SESSION_PREFERENCES };
  return parseSessionPreferences(window.localStorage.getItem(SESSION_PREFERENCES_STORAGE_KEY));
}

export function saveSessionPreferences(preferences: SessionPreferences): void {
  window.localStorage.setItem(
    SESSION_PREFERENCES_STORAGE_KEY,
    JSON.stringify(preferences),
  );
}
