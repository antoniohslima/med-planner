import { addDays, weekStart } from '@/shared/logical-clock';

import type {
  DayOutcome,
  StreakRepository,
  StreakStateRow,
} from './streak.repository';

/** A user may bank at most this many review freezes. */
export const MAX_FREEZE_STOCK = 2;
/** Freezes granted per ISO week processed. */
export const FREEZE_GRANT_PER_WEEK = 1;

/** The mutable streak numbers, without the owning user id. */
export type StreakSnapshot = Omit<StreakStateRow, 'userId'>;

export const INITIAL_SNAPSHOT: StreakSnapshot = {
  currentStreak: 0,
  recordStreak: 0,
  totalGoalsMet: 0,
  freezeStock: 0,
  lastClosedDay: null,
  lastGrantWeek: null,
};

export interface DayResolution {
  outcome: DayOutcome;
  streakAfter: number;
  next: StreakSnapshot;
}

/**
 * PURE state transition for closing exactly one logical day. Given the streak
 * state *before* the day and whether the user reviewed that day, it returns the
 * outcome and the state *after*. Order (per Spec PROMPT 11): resolve the day's
 * outcome first, then grant the weekly freeze — so a freeze earned on a day is
 * only available to protect a *later* day, never the day that earned it.
 */
export function applyDayToStreak(
  before: StreakSnapshot,
  logicalDay: string,
  hadReview: boolean,
  goalMet: boolean,
): DayResolution {
  const next: StreakSnapshot = { ...before };
  let outcome: DayOutcome;

  if (hadReview) {
    outcome = 'kept';
    next.currentStreak = before.currentStreak + 1;
    if (next.currentStreak > next.recordStreak) next.recordStreak = next.currentStreak;
    if (goalMet) next.totalGoalsMet = before.totalGoalsMet + 1;
  } else if (before.freezeStock > 0) {
    outcome = 'frozen';
    next.freezeStock = before.freezeStock - 1;
    // Streak preserved; not incremented.
  } else {
    outcome = 'broken';
    next.currentStreak = 0;
  }

  // Weekly freeze grant, once per ISO week processed.
  const week = weekStart(logicalDay);
  if (next.lastGrantWeek !== week) {
    next.freezeStock = Math.min(MAX_FREEZE_STOCK, next.freezeStock + FREEZE_GRANT_PER_WEEK);
    next.lastGrantWeek = week;
  }

  next.lastClosedDay = logicalDay;
  return { outcome, streakAfter: next.currentStreak, next };
}

export interface StreakService {
  getSnapshot(userId: string): Promise<StreakSnapshot>;
  /**
   * Close one day with a known review outcome, persisting the ledger and state.
   * Idempotent: a day already in the ledger is not reprocessed (its outcome is
   * returned as-is), except that a not-yet-met goal can still be marked met.
   */
  closeDay(
    userId: string,
    logicalDay: string,
    hadReview: boolean,
    goalMet: boolean,
  ): Promise<{ outcome: DayOutcome; streakAfter: number }>;
  /** Record today's activity from a review (kept + optional goal completion). */
  recordActivity(
    userId: string,
    logicalDay: string,
    goalMet: boolean,
  ): Promise<{ outcome: DayOutcome; streakAfter: number }>;
  /**
   * Reverse a previously-kept day when its last review is undone. Removes the
   * ledger row, decrements the streak, and moves `lastClosedDay` back one day so
   * the day can be re-closed later. A prior freeze grant is intentionally NOT
   * rolled back (grants are cheap and reversing them safely is not worth the
   * complexity); callers use this only for the current, still-open day.
   */
  reverseKeptDay(userId: string, logicalDay: string): Promise<void>;
}

export function createStreakService(repository: StreakRepository): StreakService {
  async function snapshotOf(userId: string): Promise<StreakSnapshot> {
    const state = await repository.getState(userId);
    if (!state) return { ...INITIAL_SNAPSHOT };
    const { userId: _ignored, ...snapshot } = state;
    void _ignored;
    return snapshot;
  }

  async function closeDay(
    userId: string,
    logicalDay: string,
    hadReview: boolean,
    goalMet: boolean,
  ) {
    const existing = await repository.getLedger(userId, logicalDay);
    if (existing) {
      // Already closed. Only allow upgrading an unmet goal to met.
      if (goalMet && !existing.goalMet) {
        await repository.setLedgerGoalMet(userId, logicalDay, true);
        const snapshot = await snapshotOf(userId);
        await repository.upsertState({
          userId,
          ...snapshot,
          totalGoalsMet: snapshot.totalGoalsMet + 1,
        });
      }
      return { outcome: existing.outcome, streakAfter: existing.streakAfter };
    }

    const before = await snapshotOf(userId);
    const { outcome, streakAfter, next } = applyDayToStreak(before, logicalDay, hadReview, goalMet);
    await repository.insertLedger({ userId, logicalDay, outcome, streakAfter, goalMet });
    await repository.upsertState({ userId, ...next });
    return { outcome, streakAfter };
  }

  return {
    getSnapshot: snapshotOf,
    closeDay,
    recordActivity(userId, logicalDay, goalMet) {
      return closeDay(userId, logicalDay, true, goalMet);
    },

    async reverseKeptDay(userId, logicalDay) {
      const ledger = await repository.getLedger(userId, logicalDay);
      if (!ledger || ledger.outcome !== 'kept') return;

      const snapshot = await snapshotOf(userId);
      await repository.deleteLedger(userId, logicalDay);
      await repository.upsertState({
        userId,
        ...snapshot,
        currentStreak: Math.max(0, snapshot.currentStreak - 1),
        totalGoalsMet: ledger.goalMet
          ? Math.max(0, snapshot.totalGoalsMet - 1)
          : snapshot.totalGoalsMet,
        lastClosedDay: addDays(logicalDay, -1),
      });
    },
  };
}
