import { beforeEach, describe, expect, it } from 'vitest';

import { addDays, weekStart } from '@/shared/logical-clock';
import {
  makeFakeReviewLogRepository,
  makeFakeStreakRepository,
  type FakeReviewLogRepository,
  type FakeStreakRepository,
} from '@/modules/testing/fakes';
import { createStreakService, type StreakService } from '@/modules/streak/streak.service';
import type { StreakStateRow } from '@/modules/streak/streak.repository';

import { createReconciliationService, type ReconciliationService } from '../reconciliation.service';

const USER = 'user-1';
// A guaranteed Monday, so week boundaries in the tests are predictable.
const D0 = weekStart('2026-08-12');
const day = (offset: number) => addDays(D0, offset);

let streakRepo: FakeStreakRepository;
let reviewRepo: FakeReviewLogRepository;
let streak: StreakService;
let reconciliation: ReconciliationService;

function seedState(overrides: Partial<StreakStateRow>): void {
  streakRepo.states.set(USER, {
    userId: USER,
    currentStreak: 0,
    recordStreak: 0,
    totalGoalsMet: 0,
    freezeStock: 0,
    lastClosedDay: D0,
    lastGrantWeek: weekStart(D0),
    ...overrides,
  });
}

beforeEach(() => {
  streakRepo = makeFakeStreakRepository();
  reviewRepo = makeFakeReviewLogRepository();
  streak = createStreakService(streakRepo);
  reconciliation = createReconciliationService({ streak, reviewLog: reviewRepo });
});

describe('reconcileMissedDays', () => {
  it('breaks the streak when a single day is missed without a freeze', async () => {
    seedState({ currentStreak: 5, freezeStock: 0 });

    const { processedDays } = await reconciliation.reconcileMissedDays(USER, day(2));

    expect(processedDays).toEqual([day(1)]);
    expect(streakRepo.ledgers.get(`${USER}|${day(1)}`)?.outcome).toBe('broken');
    expect((await streak.getSnapshot(USER)).currentStreak).toBe(0);
  });

  it('consumes a freeze on the first missed day, then breaks on the second', async () => {
    seedState({ currentStreak: 5, freezeStock: 1 });

    await reconciliation.reconcileMissedDays(USER, day(4)); // miss day 1, 2, 3

    expect(streakRepo.ledgers.get(`${USER}|${day(1)}`)?.outcome).toBe('frozen');
    expect(streakRepo.ledgers.get(`${USER}|${day(2)}`)?.outcome).toBe('broken');
    expect(streakRepo.ledgers.get(`${USER}|${day(3)}`)?.outcome).toBe('broken');

    const snapshot = await streak.getSnapshot(USER);
    expect(snapshot.freezeStock).toBe(0);
    expect(snapshot.currentStreak).toBe(0);
  });

  it('earns a freeze at the week boundary and consumes it on the next missed day', async () => {
    seedState({ currentStreak: 3, freezeStock: 0 });

    // Miss 8 days: day 7 is the next Monday (grant), day 8 is then frozen.
    await reconciliation.reconcileMissedDays(USER, day(9));

    expect(streakRepo.ledgers.get(`${USER}|${day(7)}`)?.outcome).toBe('broken');
    expect(streakRepo.ledgers.get(`${USER}|${day(8)}`)?.outcome).toBe('frozen');
  });

  it('resumes from where a previous run stopped (crash mid-sequence)', async () => {
    seedState({ currentStreak: 2, freezeStock: 0 });

    const first = await reconciliation.reconcileMissedDays(USER, day(5)); // close 1..4
    expect(first.processedDays).toEqual([day(1), day(2), day(3), day(4)]);

    const second = await reconciliation.reconcileMissedDays(USER, day(8)); // resume 5..7
    expect(second.processedDays).toEqual([day(5), day(6), day(7)]);

    // Every missed day was closed exactly once.
    expect(streakRepo.ledgers.size).toBe(7);
  });

  it('is idempotent when the same period is reconciled twice', async () => {
    seedState({ currentStreak: 1, freezeStock: 0 });

    await reconciliation.reconcileMissedDays(USER, day(3)); // close 1, 2
    const afterFirst = await streak.getSnapshot(USER);

    const second = await reconciliation.reconcileMissedDays(USER, day(3));
    const afterSecond = await streak.getSnapshot(USER);

    expect(second.processedDays).toEqual([]);
    expect(afterSecond).toEqual(afterFirst);
    expect(streakRepo.ledgers.size).toBe(2);
  });

  it('keeps the streak on days that had a review', async () => {
    seedState({ currentStreak: 4, freezeStock: 0 });
    await reviewRepo.insert({
      userId: USER,
      subjectId: 's1',
      logicalDay: day(1),
      correctCount: 5,
      origin: 'free',
      idempotencyKey: 'k1',
    });

    await reconciliation.reconcileMissedDays(USER, day(2));

    expect(streakRepo.ledgers.get(`${USER}|${day(1)}`)?.outcome).toBe('kept');
    expect((await streak.getSnapshot(USER)).currentStreak).toBe(5);
  });
});
