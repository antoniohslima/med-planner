import { and, eq, sql } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import { question, questionAttempt } from '@/db/schema';
import type { SubjectQuestionCounts } from '@/engine/area-question-progress';

export interface ProgressRepository {
  listSubjectQuestionCounts(userId: string): Promise<SubjectQuestionCounts[]>;
}

export function createProgressRepository(exec: Executor): ProgressRepository {
  return {
    async listSubjectQuestionCounts(userId) {
      const rows = await exec
        .select({
          subjectId: question.subjectId,
          totalQuestions: sql<number>`count(distinct ${question.id})::int`,
          doneQuestions: sql<number>`count(distinct ${questionAttempt.questionId})::int`,
          attempts: sql<number>`count(${questionAttempt.id})::int`,
          correctAttempts: sql<number>`count(${questionAttempt.id}) filter (where ${questionAttempt.correct})::int`,
        })
        .from(question)
        .leftJoin(
          questionAttempt,
          and(
            eq(questionAttempt.questionId, question.id),
            eq(questionAttempt.userId, userId),
          ),
        )
        .where(eq(question.status, 'valid'))
        .groupBy(question.subjectId);
      return rows;
    },
  };
}
