import { BLOCK_SIZE } from '@/engine/compose-plan';
import { addDays, enumerateDays } from '@/shared/logical-clock';

import type { DayPlanService } from '@/modules/day-plan/day-plan.service';
import type { StreakService } from '@/modules/streak/streak.service';
import type { SubjectProgressService } from '@/modules/subject-progress/subject-progress.service';

import type { ReviewLogRepository, ReviewLogRow } from './review-log.repository';

/**
 * Split a subject's total correct answers across its `blocks` blocks of five
 * questions each, filling earlier blocks first. e.g. 7 correct over 2 blocks
 * → [5, 2]. Each entry stays within [0, BLOCK_SIZE], which the projection and
 * effective-accuracy math both assume.
 */
function distributeCorrect(correctCount: number, blocks: number): number[] {
  const scores: number[] = [];
  let remaining = Math.max(0, Math.min(correctCount, blocks * BLOCK_SIZE));
  for (let i = 0; i < blocks; i += 1) {
    const inBlock = Math.min(BLOCK_SIZE, remaining);
    scores.push(inBlock);
    remaining -= inBlock;
  }
  return scores;
}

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

  const replayed =
    (await deps.reviewLog.findByIdempotencyKey(userId, idempotencyKey)) ??
    (await deps.reviewLog.findByIdempotencyKey(userId, `${idempotencyKey}:0`));
  if (replayed) {
    const snapshot = await deps.streak.getSnapshot(userId);
    return {
      review: replayed,
      currentStreak: snapshot.currentStreak,
      remainingItems: countPending(dayItems?.items),
      duplicate: true,
    };
  }

  const pendingItem =
    dayItems?.items.find((item) => item.subjectId === subjectId && item.status === 'pending') ??
    null;
  const origin = pendingItem ? 'planned' : 'free';

  // The item's question count is `blocks * 5`; the caller reports how many of
  // those were correct. We store one review row per underlying block (each a
  // 0..5 score) so the projection window and effective-accuracy math stay valid.
  const blocks = Math.max(1, pendingItem?.blocks ?? 1);
  const scores = distributeCorrect(correctCount, blocks);

  let anyCreated = false;
  let firstReview: ReviewLogRow | null = null;
  for (let i = 0; i < scores.length; i += 1) {
    // A stable per-block key keeps the whole action idempotent on replay.
    const blockKey = blocks === 1 ? idempotencyKey : `${idempotencyKey}:${i}`;
    const { row, created } = await deps.reviewLog.insert({
      userId,
      subjectId,
      logicalDay,
      correctCount: scores[i],
      origin,
      idempotencyKey: blockKey,
    });
    if (i === 0) firstReview = row;
    if (created) {
      anyCreated = true;
      await deps.subjectProgress.applyReview(userId, subjectId, scores[i], logicalDay);
    }
  }

  const review = firstReview!;

  if (!anyCreated) {
    const snapshot = await deps.streak.getSnapshot(userId);
    return {
      review,
      currentStreak: snapshot.currentStreak,
      remainingItems: countPending(dayItems?.items),
      duplicate: true,
    };
  }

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

  // A single subject registration writes one review per block, so undo removes
  // the whole same-day batch for that subject, not just the last block.
  const sameDayBatch = (await deps.reviewLog.listBySubject(userId, last.subjectId)).filter(
    (review) => review.logicalDay === logicalDay,
  );
  for (const review of sameDayBatch) {
    await deps.reviewLog.deleteById(review.id);
  }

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

export const REVIEW_HISTORY_DAYS = 7;

export interface ReviewHistoryDay {
  date: string;
  blocksReviewed: number;
}

export async function getReviewHistory(
  deps: { reviewLog: Pick<ReviewLogRepository, 'countByDaySince'> },
  params: { userId: string; logicalDay: string },
): Promise<ReviewHistoryDay[]> {
  const oldest = addDays(params.logicalDay, -(REVIEW_HISTORY_DAYS - 1));
  const rows = await deps.reviewLog.countByDaySince(params.userId, oldest);
  const byDay = new Map(rows.map((row) => [row.logicalDay, row.count]));
  return enumerateDays(oldest, params.logicalDay).map((date) => ({
    date,
    blocksReviewed: byDay.get(date) ?? 0,
  }));
}
