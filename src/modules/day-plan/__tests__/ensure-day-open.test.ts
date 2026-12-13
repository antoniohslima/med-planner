import { describe, expect, it } from 'vitest';

import type { AccountService } from '@/modules/account/account.service';
import type { ReconciliationService } from '@/modules/reconciliation/reconciliation.service';
import { createStreakService } from '@/modules/streak/streak.service';
import { emptyDayPlanView, makeFakeStreakRepository } from '@/modules/testing/fakes';

import type { DayPlanService } from '../day-plan.service';
import { ensureDayOpen } from '../ensure-day-open';

function account(timezone: string): AccountService {
  return {
    async getEffectivePreferences() {
      return { dailyGoal: 30, focusAreas: [], timezone };
    },
  } as unknown as AccountService;
}

describe('ensureDayOpen', () => {
  it('reconciles missed days and opens the plan for the logical day in the user timezone', async () => {
    const calls: string[] = [];
    const reconciliation: ReconciliationService = {
      async reconcileMissedDays(_userId, currentDay) {
        calls.push(`reconcile:${currentDay}`);
        return { processedDays: ['2026-12-11'] };
      },
    };
    const dayPlan = {
      async openDay(_userId: string, logicalDay: string) {
        calls.push(`open:${logicalDay}`);
        return emptyDayPlanView('plan-1', logicalDay);
      },
    } as unknown as DayPlanService;

    const result = await ensureDayOpen(
      {
        account: account('America/Sao_Paulo'),
        reconciliation,
        dayPlan,
        streak: createStreakService(makeFakeStreakRepository()),
        now: () => new Date('2026-12-13T05:30:00Z'),
      },
      'user-1',
    );

    expect(result.logicalDay).toBe('2026-12-12');
    expect(calls).toEqual(['reconcile:2026-12-12', 'open:2026-12-12']);
    expect(result.reconciledDays).toEqual(['2026-12-11']);
    expect(result.streak.currentStreak).toBe(0);
  });
});
