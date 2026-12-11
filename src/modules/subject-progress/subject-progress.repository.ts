import { and, eq, inArray } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import { subjectProgress } from '@/db/schema';

/** Derived per-subject performance cache (projection of the review log). */
export interface SubjectProgressRow {
  userId: string;
  subjectId: string;
  recentScores: number[];
  lastReviewDay: string | null;
  reviewCount: number;
  questionsAttempted: number;
  questionsCorrect: number;
  nextReviewDay: string | null;
}

export interface SubjectProgressRepository {
  get(userId: string, subjectId: string): Promise<SubjectProgressRow | null>;
  getForSubjects(userId: string, subjectIds: string[]): Promise<SubjectProgressRow[]>;
  upsert(row: SubjectProgressRow): Promise<void>;
}

function toRow(row: {
  userId: string;
  subjectId: string;
  recentScores: number[] | null;
  lastReviewDay: string | null;
  reviewCount: number | null;
  questionsAttempted: number | null;
  questionsCorrect: number | null;
  nextReviewDay: string | null;
}): SubjectProgressRow {
  return {
    userId: row.userId,
    subjectId: row.subjectId,
    recentScores: row.recentScores ?? [],
    lastReviewDay: row.lastReviewDay,
    reviewCount: row.reviewCount ?? 0,
    questionsAttempted: row.questionsAttempted ?? 0,
    questionsCorrect: row.questionsCorrect ?? 0,
    nextReviewDay: row.nextReviewDay,
  };
}

export function createSubjectProgressRepository(exec: Executor): SubjectProgressRepository {
  return {
    async get(userId, subjectId) {
      const rows = await exec
        .select()
        .from(subjectProgress)
        .where(and(eq(subjectProgress.userId, userId), eq(subjectProgress.subjectId, subjectId)))
        .limit(1);
      return rows[0] ? toRow(rows[0]) : null;
    },

    async getForSubjects(userId, subjectIds) {
      if (subjectIds.length === 0) return [];
      const rows = await exec
        .select()
        .from(subjectProgress)
        .where(
          and(eq(subjectProgress.userId, userId), inArray(subjectProgress.subjectId, subjectIds)),
        );
      return rows.map(toRow);
    },

    async upsert(row) {
      await exec
        .insert(subjectProgress)
        .values({
          userId: row.userId,
          subjectId: row.subjectId,
          recentScores: row.recentScores,
          lastReviewDay: row.lastReviewDay,
          reviewCount: row.reviewCount,
          questionsAttempted: row.questionsAttempted,
          questionsCorrect: row.questionsCorrect,
          nextReviewDay: row.nextReviewDay,
        })
        .onConflictDoUpdate({
          target: [subjectProgress.userId, subjectProgress.subjectId],
          set: {
            recentScores: row.recentScores,
            lastReviewDay: row.lastReviewDay,
            reviewCount: row.reviewCount,
            questionsAttempted: row.questionsAttempted,
            questionsCorrect: row.questionsCorrect,
            nextReviewDay: row.nextReviewDay,
          },
        });
    },
  };
}
