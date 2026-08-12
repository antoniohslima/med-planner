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
}

export interface PreferencesInput {
  dailyGoal?: number;
  focusAreas?: string[];
  journeyStage?: string;
  timezone?: string;
}

export interface AccountRepository {
  getUser(userId: string): Promise<UserRow | null>;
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
}

export function createAccountRepository(exec: Executor): AccountRepository {
  return {
    async getUser(userId) {
      const rows = await exec.select().from(user).where(eq(user.id, userId)).limit(1);
      const row = rows[0];
      return row ? { id: row.id, email: row.email, timezone: row.timezone } : null;
    },

    async ensureUser(userId, email, timezone) {
      await exec
        .insert(user)
        .values({ id: userId, email, ...(timezone ? { timezone } : {}) })
        .onConflictDoNothing({ target: user.id });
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
        })
        .onConflictDoUpdate({
          target: preferences.userId,
          set: {
            dailyGoal: input.dailyGoal,
            focusAreas: input.focusAreas,
            journeyStage: input.journeyStage,
          },
        });
    },
  };
}
