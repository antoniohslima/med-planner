import { isValidTimezone } from '@/shared/logical-clock';

import type {
  AccountRepository,
  PreferencesInput,
  PreferencesRow,
  UserRow,
} from './account.repository';

/** Default daily question goal when a user has no preferences row yet. */
export const DEFAULT_DAILY_GOAL = 30;
export const MIN_DAILY_GOAL = 10;
export const MAX_DAILY_GOAL = 200;
export const DEFAULT_TIMEZONE = 'America/Sao_Paulo';

export interface AccountProfile {
  user: UserRow;
  preferences: PreferencesRow | null;
}

export interface EffectivePreferences {
  dailyGoal: number;
  focusAreas: string[];
  timezone: string;
}

export interface AccountService {
  /**
   * No-op. The `user` row is always created by `auth.register` before any
   * caller of this runs; kept for interface stability.
   */
  ensureUser(userId: string, email: string, timezone?: string): Promise<void>;
  getProfile(userId: string): Promise<AccountProfile | null>;
  /** Preferences merged with defaults + the user's timezone — used by day-plan. */
  getEffectivePreferences(userId: string): Promise<EffectivePreferences>;
  updatePreferences(userId: string, input: PreferencesInput): Promise<PreferencesRow>;
}

export function createAccountService(repository: AccountRepository): AccountService {
  async function loadEffective(userId: string): Promise<EffectivePreferences> {
    const [user, prefs] = await Promise.all([
      repository.getUser(userId),
      repository.getPreferences(userId),
    ]);
    return {
      dailyGoal: prefs?.dailyGoal ?? DEFAULT_DAILY_GOAL,
      focusAreas: prefs?.focusAreas ?? [],
      timezone: user?.timezone && isValidTimezone(user.timezone) ? user.timezone : DEFAULT_TIMEZONE,
    };
  }

  return {
    ensureUser(userId, email, timezone) {
      return repository.ensureUser(userId, email, timezone);
    },

    async getProfile(userId) {
      const user = await repository.getUser(userId);
      if (!user) return null;
      const preferences = await repository.getPreferences(userId);
      return { user, preferences };
    },

    getEffectivePreferences: loadEffective,

    async updatePreferences(userId, input) {
      if (input.timezone) {
        await repository.setTimezone(userId, input.timezone);
      }
      const existing = await repository.getPreferences(userId);
      const merged = {
        dailyGoal: clampDailyGoal(input.dailyGoal ?? existing?.dailyGoal ?? DEFAULT_DAILY_GOAL),
        focusAreas: input.focusAreas ?? existing?.focusAreas ?? [],
        journeyStage: input.journeyStage ?? existing?.journeyStage ?? null,
        reminderEnabled: input.reminderEnabled ?? existing?.reminderEnabled ?? false,
        reminderTime:
          input.reminderTime !== undefined
            ? input.reminderTime
            : (existing?.reminderTime ?? null),
      };
      await repository.upsertPreferences(userId, merged);
      return { userId, ...merged };
    },
  };
}

function clampDailyGoal(value: number): number {
  return Math.min(MAX_DAILY_GOAL, Math.max(MIN_DAILY_GOAL, Math.round(value)));
}
