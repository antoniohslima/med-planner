import { toLogicalDay } from '@/shared/logical-clock';

import type { AccountService } from '@/modules/account/account.service';
import type { ReconciliationService } from '@/modules/reconciliation/reconciliation.service';
import type { StreakService, StreakSnapshot } from '@/modules/streak/streak.service';

import type { DayPlanService, DayPlanView } from './day-plan.service';

/**
 * THE SINGLE GATE. Every entry into the app funnels through here:
 *   1. resolve the current logical day from the user's timezone,
 *   2. close any missed days in order (reconciliation),
 *   3. open today's plan (idempotent — building it once, returning it after),
 *   4. report the streak.
 *
 * Kept as a pure orchestration over injected services so it can run inside a
 * transaction (see the container) and be unit-tested with fakes.
 */
export interface EnsureDayOpenDeps {
  account: AccountService;
  reconciliation: ReconciliationService;
  dayPlan: DayPlanService;
  streak: StreakService;
  now: () => Date;
}

export interface DayOpenResult {
  logicalDay: string;
  plan: DayPlanView;
  streak: StreakSnapshot;
  reconciledDays: string[];
}

export async function ensureDayOpen(
  deps: EnsureDayOpenDeps,
  userId: string,
): Promise<DayOpenResult> {
  const preferences = await deps.account.getEffectivePreferences(userId);
  const logicalDay = toLogicalDay(deps.now(), preferences.timezone);

  const { processedDays } = await deps.reconciliation.reconcileMissedDays(userId, logicalDay);
  const plan = await deps.dayPlan.openDay(userId, logicalDay);
  const streak = await deps.streak.getSnapshot(userId);

  return { logicalDay, plan, streak, reconciledDays: processedDays };
}
