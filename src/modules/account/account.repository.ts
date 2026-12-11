import { eq } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import { preferences, user } from '@/db/schema';

export interface UserRow {
  id: string;
  email: string;
  timezone: string;
}

export interface PreferencesRow {
  userId: string;
  dailyGoal: number;
  focusAreas: string[];
  journeyStage: string | null;
  reminderEnabled: boolean;
  reminderTime: string | null;
}

export interface PreferencesInput {
  dailyGoal?: number;
  focusAreas?: string[];
  journeyStage?: string;
  timezone?: string;
  reminderEnabled?: boolean;
  reminderTime?: string | null;
}

export interface AccountRepository {
  getUser(userId: string): Promise<UserRow | null>;
  /**
   * No-op. The `user` row is always created by `auth.register` before any code
   * path that would call this runs (callers execute post-register or behind
   * `withAuth`, and a valid session implies a `user` row via FK). Kept for
   * interface stability; callers may be simplified in a later pass.
   */
  ensureUser(userId: string, email: string, timezone?: string): Promise<void>;
  setTimezone(userId: string, timezone: string): Promise<void>;
  getPreferences(userId: string): Promise<PreferencesRow | null>;
  upsertPreferences(userId: string, input: ResolvedPreferences): Promise<void>;
}

/** Fully-resolved preference values ready to persist (journeyStage may be null). */
export interface ResolvedPreferences {
  dailyGoal: number;
  focusAreas: string[];
  journeyStage: string | null;
  reminderEnabled: boolean;
  reminderTime: string | null;
}

export function createAccountRepository(exec: Executor): AccountRepository {
  return {
    async getUser(userId) {
      const rows = await exec.select().from(user).where(eq(user.id, userId)).limit(1);
      const row = rows[0];
      return row ? { id: row.id, email: row.email, timezone: row.timezone } : null;
    },

    async ensureUser() {
      // No-op: accounts are always created by auth.register before this runs.
      // Kept for interface stability; callers may be simplified in a later pass.
      return;
    },

    async setTimezone(userId, timezone) {
      await exec.update(user).set({ timezone }).where(eq(user.id, userId));
    },

    async getPreferences(userId) {
      const rows = await exec
        .select()
        .from(preferences)
        .where(eq(preferences.userId, userId))
        .limit(1);
      const row = rows[0];
      if (!row) return null;
      return {
        userId: row.userId,
        dailyGoal: row.dailyGoal,
        focusAreas: row.focusAreas ?? [],
        journeyStage: row.journeyStage,
        reminderEnabled: row.reminderEnabled,
        reminderTime: row.reminderTime,
      };
    },

    async upsertPreferences(userId, input) {
      await exec
        .insert(preferences)
        .values({
          userId,
          dailyGoal: input.dailyGoal,
          focusAreas: input.focusAreas,
          journeyStage: input.journeyStage,
          reminderEnabled: input.reminderEnabled,
          reminderTime: input.reminderTime,
        })
        .onConflictDoUpdate({
          target: preferences.userId,
          set: {
            dailyGoal: input.dailyGoal,
            focusAreas: input.focusAreas,
            journeyStage: input.journeyStage,
            reminderEnabled: input.reminderEnabled,
            reminderTime: input.reminderTime,
          },
        });
    },
  };
}
