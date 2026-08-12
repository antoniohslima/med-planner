import type { DayPlanService } from '@/modules/day-plan/day-plan.service';
import type { StreakService } from '@/modules/streak/streak.service';
import type { SubjectProgressService } from '@/modules/subject-progress/subject-progress.service';

import type { ReviewLogRepository, ReviewLogRow } from './review-log.repository';

/**
 * Collaborators for a single review transaction. In production every member is
 * bound to the same database transaction; in tests they are in-memory fakes.
 */
export interface ReviewLogDeps {
  reviewLog: ReviewLogRepository;
  subjectProgress: SubjectProgressService;
  dayPlan: DayPlanService;
  streak: StreakService;
}

export interface RegisterBlockParams {
  userId: string;
  subjectId: string;
  correctCount: number;
  idempotencyKey: string;
  logicalDay: string;
}

export interface RegisterBlockResult {
  review: ReviewLogRow;
  currentStreak: number;
  remainingItems: number;
  duplicate: boolean;
}

function countPending(items: { status: string }[] | undefined): number {
  return items ? items.filter((item) => item.status === 'pending').length : 0;
}

/**
 * Register one block review. The whole body is meant to run inside a single
 * transaction (see the container). It is idempotent on `idempotencyKey`: a
 * replay returns the stored review without re-applying any projection, so the
 * subject_progress window and streak are never double-counted.
 */
export async function registerBlock(
  deps: ReviewLogDeps,
  params: RegisterBlockParams,
): Promise<RegisterBlockResult> {
  const { userId, subjectId, correctCount, idempotencyKey, logicalDay } = params;

  const dayItems = await deps.dayPlan.getItemsForDay(userId, logicalDay);
  const pendingItem =
    dayItems?.items.find((item) => item.subjectId === subjectId && item.status === 'pending') ??
    null;
  const origin = pendingItem ? 'planned' : 'free';

  const { row: review, created } = await deps.reviewLog.insert({
    userId,
    subjectId,
    logicalDay,
    correctCount,
    origin,
    idempotencyKey,
  });

  if (!created) {
    const snapshot = await deps.streak.getSnapshot(userId);
    return {
      review,
      currentStreak: snapshot.currentStreak,
      remainingItems: countPending(dayItems?.items),
      duplicate: true,
    };
  }

  // Append-only truth is written; now update the projections.
  await deps.subjectProgress.applyReview(userId, subjectId, correctCount, logicalDay);
  if (pendingItem) {
    await deps.dayPlan.setItemStatus(pendingItem.id, 'done');
  }

  const refreshed = await deps.dayPlan.getItemsForDay(userId, logicalDay);
  const planComplete =
    !!refreshed &&
    refreshed.items.length > 0 &&
    refreshed.items.every((item) => item.status !== 'pending');

  const { streakAfter } = await deps.streak.recordActivity(userId, logicalDay, planComplete);

  return {
    review,
    currentStreak: streakAfter,
    remainingItems: countPending(refreshed?.items),
    duplicate: false,
  };
}

export interface UndoLastReviewResult {
  undone: boolean;
  review?: ReviewLogRow;
}

/**
 * Undo the most recent review of `logicalDay`: delete it, rebuild the subject's
 * progress projection from its remaining log, revert a completed plan item back
 * to pending when nothing else covers it that day, and reverse the streak if the
 * day is no longer active.
 */
export async function undoLastReview(
  deps: ReviewLogDeps,
  params: { userId: string; logicalDay: string },
): Promise<UndoLastReviewResult> {
  const { userId, logicalDay } = params;

  const last = await deps.reviewLog.findLastOfDay(userId, logicalDay);
  if (!last) return { undone: false };

  await deps.reviewLog.deleteById(last.id);

  const remaining = await deps.reviewLog.listBySubject(userId, last.subjectId);
  await deps.subjectProgress.recomputeFromLog(
    userId,
    last.subjectId,
    remaining.map((review) => ({ correctCount: review.correctCount, logicalDay: review.logicalDay })),
  );

  const stillReviewedToday = remaining.some((review) => review.logicalDay === logicalDay);
  if (!stillReviewedToday) {
    const dayItems = await deps.dayPlan.getItemsForDay(userId, logicalDay);
    const doneItem = dayItems?.items.find(
      (item) => item.subjectId === last.subjectId && item.status === 'done',
    );
    if (doneItem) {
      await deps.dayPlan.setItemStatus(doneItem.id, 'pending');
    }
  }

  // If the day has no reviews left at all, it is no longer "kept".
  const anyReviewToday = await deps.reviewLog.existsForDay(userId, logicalDay);
  if (!anyReviewToday) {
    await deps.streak.reverseKeptDay(userId, logicalDay);
  }

  return { undone: true, review: last };
}
