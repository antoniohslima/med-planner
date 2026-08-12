import { RECENT_WINDOW_BLOCKS } from '@/engine/effective-accuracy';

import type { SubjectProgressRepository, SubjectProgressRow } from './subject-progress.repository';

/** A single historical block, oldest-to-newest when passed to recompute. */
export interface ReviewEntry {
  correctCount: number;
  logicalDay: string;
}

export interface SubjectProgressService {
  /** Fold one new block into the projection (append to the recent window). */
  applyReview(
    userId: string,
    subjectId: string,
    correctCount: number,
    logicalDay: string,
  ): Promise<SubjectProgressRow>;
  /** Rebuild the projection from the full ordered log (used by undo). */
  recomputeFromLog(
    userId: string,
    subjectId: string,
    orderedReviews: ReviewEntry[],
  ): Promise<SubjectProgressRow>;
  getForSubjects(userId: string, subjectIds: string[]): Promise<SubjectProgressRow[]>;
}

/** Keep only the most recent window of block scores. */
function lastWindow(scores: number[]): number[] {
  return scores.slice(-RECENT_WINDOW_BLOCKS);
}

export function createSubjectProgressService(
  repository: SubjectProgressRepository,
): SubjectProgressService {
  return {
    async applyReview(userId, subjectId, correctCount, logicalDay) {
      const existing = await repository.get(userId, subjectId);
      const recentScores = lastWindow([...(existing?.recentScores ?? []), correctCount]);
      const row: SubjectProgressRow = {
        userId,
        subjectId,
        recentScores,
        lastReviewDay: logicalDay,
        reviewCount: (existing?.reviewCount ?? 0) + 1,
      };
      await repository.upsert(row);
      return row;
    },

    async recomputeFromLog(userId, subjectId, orderedReviews) {
      const recentScores = lastWindow(orderedReviews.map((review) => review.correctCount));
      const lastReviewDay = orderedReviews.at(-1)?.logicalDay ?? null;
      const row: SubjectProgressRow = {
        userId,
        subjectId,
        recentScores,
        lastReviewDay,
        reviewCount: orderedReviews.length,
      };
      await repository.upsert(row);
      return row;
    },

    getForSubjects(userId, subjectIds) {
      return repository.getForSubjects(userId, subjectIds);
    },
  };
}
