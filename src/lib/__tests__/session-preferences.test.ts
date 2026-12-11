import { describe, expect, it } from 'vitest';

import {
  DEFAULT_GAMEPAD_MAPPING,
  DEFAULT_SESSION_PREFERENCES,
  gamepadButtonLabel,
  parseSessionPreferences,
} from '../session-preferences';

describe('parseSessionPreferences', () => {
  it('returns defaults for empty or invalid storage', () => {
    expect(parseSessionPreferences(null)).toEqual(DEFAULT_SESSION_PREFERENCES);
    expect(parseSessionPreferences('not json')).toEqual(DEFAULT_SESSION_PREFERENCES);
  });

  it('keeps valid values and repairs invalid ones', () => {
    const parsed = parseSessionPreferences(
      JSON.stringify({
        fontScale: 1.125,
        showTimer: false,
        pomodoroEnabled: true,
        pomodoroFocusMinutes: 50,
        pomodoroBreakMinutes: 999,
        gamepadEnabled: false,
        gamepadMapping: { confirm: 5, pause: 'options' },
      }),
    );
    expect(parsed.fontScale).toBe(1.125);
    expect(parsed.showTimer).toBe(false);
    expect(parsed.showCounter).toBe(true);
    expect(parsed.pomodoroEnabled).toBe(true);
    expect(parsed.pomodoroFocusMinutes).toBe(50);
    expect(parsed.pomodoroBreakMinutes).toBe(120);
    expect(parsed.gamepadEnabled).toBe(false);
    expect(parsed.gamepadMapping.confirm).toBe(5);
    expect(parsed.gamepadMapping.pause).toBe(DEFAULT_GAMEPAD_MAPPING.pause);
  });
});

describe('gamepadButtonLabel', () => {
  it('labels PlayStation and Xbox buttons', () => {
    expect(gamepadButtonLabel(0)).toBe('✕ / A');
    expect(gamepadButtonLabel(9)).toBe('Options / Menu');
    expect(gamepadButtonLabel(99)).toBe('Botão 99');
  });
});
