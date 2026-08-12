import { and, eq } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import { dayLedger, streakState } from '@/db/schema';

export type DayOutcome = 'kept' | 'frozen' | 'broken';

export interface StreakStateRow {
  userId: string;
  currentStreak: number;
  recordStreak: number;
  totalGoalsMet: number;
  freezeStock: number;
  lastClosedDay: string | null;
  lastGrantWeek: string | null;
}

export interface DayLedgerRow {
  userId: string;
  logicalDay: string;
  outcome: DayOutcome;
  streakAfter: number;
  goalMet: boolean;
}

export interface StreakRepository {
  getState(userId: string): Promise<StreakStateRow | null>;
  upsertState(state: StreakStateRow): Promise<void>;
  getLedger(userId: string, logicalDay: string): Promise<DayLedgerRow | null>;
  /** Append a ledger row; idempotent on (user_id, logical_day). */
  insertLedger(entry: DayLedgerRow): Promise<void>;
  setLedgerGoalMet(userId: string, logicalDay: string, goalMet: boolean): Promise<void>;
  deleteLedger(userId: string, logicalDay: string): Promise<void>;
}

export function createStreakRepository(exec: Executor): StreakRepository {
  return {
    async getState(userId) {
      const rows = await exec
        .select()
        .from(streakState)
        .where(eq(streakState.userId, userId))
        .limit(1);
      const row = rows[0];
      if (!row) return null;
      return {
        userId: row.userId,
        currentStreak: row.currentStreak ?? 0,
        recordStreak: row.recordStreak ?? 0,
        totalGoalsMet: row.totalGoalsMet ?? 0,
        freezeStock: row.freezeStock,
        lastClosedDay: row.lastClosedDay,
        lastGrantWeek: row.lastGrantWeek,
      };
    },

    async upsertState(state) {
      await exec
        .insert(streakState)
        .values(state)
        .onConflictDoUpdate({
          target: streakState.userId,
          set: {
            currentStreak: state.currentStreak,
            recordStreak: state.recordStreak,
            totalGoalsMet: state.totalGoalsMet,
            freezeStock: state.freezeStock,
            lastClosedDay: state.lastClosedDay,
            lastGrantWeek: state.lastGrantWeek,
          },
        });
    },

    async getLedger(userId, logicalDay) {
      const rows = await exec
        .select()
        .from(dayLedger)
        .where(and(eq(dayLedger.userId, userId), eq(dayLedger.logicalDay, logicalDay)))
        .limit(1);
      const row = rows[0];
      if (!row) return null;
      return {
        userId: row.userId,
        logicalDay: row.logicalDay,
        outcome: (row.outcome ?? 'broken') as DayOutcome,
        streakAfter: row.streakAfter ?? 0,
        goalMet: row.goalMet ?? false,
      };
    },

    async insertLedger(entry) {
      await exec
        .insert(dayLedger)
        .values(entry)
        .onConflictDoNothing({ target: [dayLedger.userId, dayLedger.logicalDay] });
    },

    async setLedgerGoalMet(userId, logicalDay, goalMet) {
      await exec
        .update(dayLedger)
        .set({ goalMet })
        .where(and(eq(dayLedger.userId, userId), eq(dayLedger.logicalDay, logicalDay)));
    },

    async deleteLedger(userId, logicalDay) {
      await exec
        .delete(dayLedger)
        .where(and(eq(dayLedger.userId, userId), eq(dayLedger.logicalDay, logicalDay)));
    },
  };
}
