import { describe, expect, it } from 'vitest';

import { weekStart } from '@/shared/logical-clock';
import { createStreakService } from '@/modules/streak/streak.service';
import { createSubjectProgressService } from '@/modules/subject-progress/subject-progress.service';
import type { PlanItemRow } from '@/modules/day-plan/day-plan.repository';
import {
  makeFakeDayPlanService,
  makeFakeReviewLogRepository,
  makeFakeStreakRepository,
  makeFakeSubjectProgressRepository,
  type FakeReviewLogRepository,
  type FakeStreakRepository,
} from '@/modules/testing/fakes';

import { registerBlock, undoLastReview, type ReviewLogDeps } from '../review-log.service';

const USER = 'user-1';
const DAY = weekStart('2026-08-12'); // a Monday

function planItem(overrides: Partial<PlanItemRow>): PlanItemRow {
  return {
    id: 'item-1',
    planId: 'plan-1',
    subjectId: 's1',
    blocks: 1,
    origin: 'priority',
    factors: {},
    status: 'pending',
    ...overrides,
  };
}

function makeDeps(items: PlanItemRow[]): {
  deps: ReviewLogDeps;
  reviewRepo: FakeReviewLogRepository;
  streakRepo: FakeStreakRepository;
} {
  const reviewRepo = makeFakeReviewLogRepository();
  const streakRepo = makeFakeStreakRepository();
  const deps: ReviewLogDeps = {
    reviewLog: reviewRepo,
    subjectProgress: createSubjectProgressService(makeFakeSubjectProgressRepository()),
    dayPlan: makeFakeDayPlanService({ planId: 'plan-1', logicalDay: DAY, items }),
    streak: createStreakService(streakRepo),
  };
  return { deps, reviewRepo, streakRepo };
}

describe('registerBlock', () => {
  it('records a review, marks the plan item done, and keeps the day', async () => {
    const { deps, reviewRepo, streakRepo } = makeDeps([planItem({})]);

    const result = await registerBlock(deps, {
      userId: USER,
      subjectId: 's1',
      correctCount: 4,
      idempotencyKey: 'key-1',
      logicalDay: DAY,
    });

    expect(result.duplicate).toBe(false);
    expect(result.currentStreak).toBe(1);
    expect(result.remainingItems).toBe(0);
    expect(reviewRepo.rows).toHaveLength(1);
    expect(reviewRepo.rows[0].origin).toBe('planned');
    expect(streakRepo.ledgers.get(`${USER}|${DAY}`)?.outcome).toBe('kept');
    // Single-item plan completed → goal met.
    expect(streakRepo.ledgers.get(`${USER}|${DAY}`)?.goalMet).toBe(true);
  });

  it('is idempotent: replaying the same idempotency key does not double-count', async () => {
    const { deps, reviewRepo, streakRepo } = makeDeps([planItem({})]);
    const params = {
      userId: USER,
      subjectId: 's1',
      correctCount: 4,
      idempotencyKey: 'key-1',
      logicalDay: DAY,
    };

    const first = await registerBlock(deps, params);
    const second = await registerBlock(deps, params);

    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(reviewRepo.rows).toHaveLength(1);
    // Streak was incremented exactly once.
    expect(streakRepo.states.get(USER)?.currentStreak).toBe(1);
    expect(second.currentStreak).toBe(1);
  });

  it('is idempotent for multi-block items replayed after the item is done', async () => {
    const { deps, reviewRepo } = makeDeps([planItem({ blocks: 2 })]);
    const params = {
      userId: USER,
      subjectId: 's1',
      correctCount: 7,
      idempotencyKey: 'key-multi',
      logicalDay: DAY,
    };

    const first = await registerBlock(deps, params);
    const replay = await registerBlock(deps, params);

    expect(first.duplicate).toBe(false);
    expect(replay.duplicate).toBe(true);
    expect(replay.review.id).toBe(first.review.id);
    expect(reviewRepo.rows.map((row) => row.correctCount)).toEqual([5, 2]);
  });

  it('marks a free-study review when no pending plan item matches', async () => {
    const { deps, reviewRepo } = makeDeps([planItem({ subjectId: 'other' })]);

    await registerBlock(deps, {
      userId: USER,
      subjectId: 's1',
      correctCount: 3,
      idempotencyKey: 'key-1',
      logicalDay: DAY,
    });

    expect(reviewRepo.rows[0].origin).toBe('free');
  });

  it('leaves the goal unmet while other items remain pending', async () => {
    const { deps, streakRepo } = makeDeps([
      planItem({ id: 'item-1', subjectId: 's1' }),
      planItem({ id: 'item-2', subjectId: 's2' }),
    ]);

    const result = await registerBlock(deps, {
      userId: USER,
      subjectId: 's1',
      correctCount: 5,
      idempotencyKey: 'key-1',
      logicalDay: DAY,
    });

    expect(result.remainingItems).toBe(1);
    expect(streakRepo.ledgers.get(`${USER}|${DAY}`)?.outcome).toBe('kept');
    expect(streakRepo.ledgers.get(`${USER}|${DAY}`)?.goalMet).toBe(false);
  });
});

describe('undoLastReview', () => {
  it('removes the review, reverts the item to pending, and reverses the kept day', async () => {
    const { deps, reviewRepo, streakRepo } = makeDeps([planItem({})]);
    const params = {
      userId: USER,
      subjectId: 's1',
      correctCount: 4,
      idempotencyKey: 'key-1',
      logicalDay: DAY,
    };
    await registerBlock(deps, params);

    const undo = await undoLastReview(deps, { userId: USER, logicalDay: DAY });

    expect(undo.undone).toBe(true);
    expect(reviewRepo.rows).toHaveLength(0);
    // Day no longer has a review → ledger removed, streak reversed.
    expect(streakRepo.ledgers.get(`${USER}|${DAY}`)).toBeUndefined();
    expect(streakRepo.states.get(USER)?.currentStreak).toBe(0);

    // The plan item is pending again.
    const items = await deps.dayPlan.getItemsForDay(USER, DAY);
    expect(items?.items[0].status).toBe('pending');
  });

  it('is a no-op when there is nothing to undo', async () => {
    const { deps } = makeDeps([planItem({})]);
    const undo = await undoLastReview(deps, { userId: USER, logicalDay: DAY });
    expect(undo.undone).toBe(false);
  });
});
