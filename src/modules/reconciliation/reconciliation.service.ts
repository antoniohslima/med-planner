import { enumerateDays } from '@/shared/logical-clock';

import type { StreakService } from '@/modules/streak/streak.service';

/**
 * Reconciliation closes every logical day the user missed since their last
 * closed day, strictly in chronological order. Sequencing matters: a freeze is
 * granted per week and consumed per day, so processing out of order would yield
 * a different streak. The current day is deliberately left open — it is closed
 * by `registerBlock` when the user reviews, or reconciled on a later visit.
 */
export interface ReconciliationDeps {
  streak: StreakService;
  reviewLog: { existsForDay(userId: string, logicalDay: string): Promise<boolean> };
}

export interface ReconciliationService {
  reconcileMissedDays(
    userId: string,
    currentDay: string,
  ): Promise<{ processedDays: string[] }>;
}

export function createReconciliationService(deps: ReconciliationDeps): ReconciliationService {
  return {
    async reconcileMissedDays(userId, currentDay) {
      const snapshot = await deps.streak.getSnapshot(userId);
      const lastClosed = snapshot.lastClosedDay;

      // A brand-new user has nothing to reconcile; their first day is closed by
      // their first review.
      if (!lastClosed) return { processedDays: [] };

      // Days strictly between the last closed day and today (both excluded).
      const missed = enumerateDays(lastClosed, currentDay).slice(1, -1);

      const processedDays: string[] = [];
      for (const day of missed) {
        const hadReview = await deps.reviewLog.existsForDay(userId, day);
        // closeDay is idempotent and reads/writes state per call, so the loop is
        // sequential and crash-resumable.
        await deps.streak.closeDay(userId, day, hadReview, false);
        processedDays.push(day);
      }

      return { processedDays };
    },
  };
}
