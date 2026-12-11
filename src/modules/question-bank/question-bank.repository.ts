import { and, asc, eq } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import { question, questionAttempt, questionSession, questionSessionItem } from '@/db/schema';

export type QuestionStatus = 'valid' | 'annulled' | 'outdated' | 'problematic';
export type Metacognition =
  | 'confident_correct'
  | 'lucky_correct'
  | 'concept_error'
  | 'distraction_error';

export interface QuestionRow {
  id: string;
  subjectId: string;
  statement: string;
  alternatives: string[];
  correctAlternative: number;
  institution: string;
  board: string | null;
  year: number | null;
  examType: 'R1' | 'R+';
  status: QuestionStatus;
  comment: string | null;
  source: 'example' | 'imported';
}

export interface QuestionSessionRow {
  id: string;
  userId: string;
  filters: Record<string, unknown>;
  totalQuestions: number;
  status: 'in_progress' | 'finished';
}

export interface QuestionAttemptRow {
  id: string;
  userId: string;
  sessionId: string | null;
  questionId: string;
  subjectId: string;
  chosenAlternative: number;
  correct: boolean;
  metacognition: Metacognition | null;
  logicalDay: string;
  nextReviewDay: string | null;
}

export interface QuestionBankRepository {
  listQuestions(): Promise<QuestionRow[]>;
  insertQuestions(rows: QuestionRow[]): Promise<void>;
  createSession(
    userId: string,
    filters: Record<string, unknown>,
    questionIds: string[],
  ): Promise<QuestionSessionRow>;
  getSession(sessionId: string): Promise<QuestionSessionRow | null>;
  getSessionQuestionIds(sessionId: string): Promise<string[]>;
  finishSession(sessionId: string): Promise<void>;
  getAttempt(sessionId: string, questionId: string): Promise<QuestionAttemptRow | null>;
  insertAttempt(row: Omit<QuestionAttemptRow, 'id'>): Promise<QuestionAttemptRow>;
  setAttemptMetacognition(
    attemptId: string,
    metacognition: Metacognition,
    nextReviewDay: string,
  ): Promise<void>;
  listAttempts(userId: string): Promise<QuestionAttemptRow[]>;
}

function toQuestionRow(row: typeof question.$inferSelect): QuestionRow {
  return {
    id: row.id,
    subjectId: row.subjectId,
    statement: row.statement,
    alternatives: row.alternatives,
    correctAlternative: row.correctAlternative,
    institution: row.institution,
    board: row.board,
    year: row.year,
    examType: row.examType,
    status: row.status,
    comment: row.comment,
    source: row.source,
  };
}

function toAttemptRow(row: typeof questionAttempt.$inferSelect): QuestionAttemptRow {
  return {
    id: row.id,
    userId: row.userId,
    sessionId: row.sessionId,
    questionId: row.questionId,
    subjectId: row.subjectId,
    chosenAlternative: row.chosenAlternative,
    correct: row.correct,
    metacognition: row.metacognition,
    logicalDay: row.logicalDay,
    nextReviewDay: row.nextReviewDay,
  };
}

export function createQuestionBankRepository(exec: Executor): QuestionBankRepository {
  return {
    async listQuestions() {
      const rows = await exec.select().from(question);
      return rows.map(toQuestionRow);
    },

    async insertQuestions(rows) {
      if (rows.length === 0) return;
      await exec.insert(question).values(rows).onConflictDoNothing();
    },

    async createSession(userId, filters, questionIds) {
      const inserted = await exec
        .insert(questionSession)
        .values({ userId, filters, totalQuestions: questionIds.length })
        .returning();
      const session = inserted[0];
      await exec.insert(questionSessionItem).values(
        questionIds.map((questionId, position) => ({
          sessionId: session.id,
          questionId,
          position,
        })),
      );
      return {
        id: session.id,
        userId: session.userId,
        filters,
        totalQuestions: session.totalQuestions,
        status: session.status,
      };
    },

    async getSession(sessionId) {
      const rows = await exec
        .select()
        .from(questionSession)
        .where(eq(questionSession.id, sessionId))
        .limit(1);
      const row = rows[0];
      if (!row) return null;
      return {
        id: row.id,
        userId: row.userId,
        filters: (row.filters ?? {}) as Record<string, unknown>,
        totalQuestions: row.totalQuestions,
        status: row.status,
      };
    },

    async getSessionQuestionIds(sessionId) {
      const rows = await exec
        .select()
        .from(questionSessionItem)
        .where(eq(questionSessionItem.sessionId, sessionId))
        .orderBy(asc(questionSessionItem.position));
      return rows.map((row) => row.questionId);
    },

    async finishSession(sessionId) {
      await exec
        .update(questionSession)
        .set({ status: 'finished', finishedAt: new Date() })
        .where(eq(questionSession.id, sessionId));
    },

    async getAttempt(sessionId, questionId) {
      const rows = await exec
        .select()
        .from(questionAttempt)
        .where(
          and(
            eq(questionAttempt.sessionId, sessionId),
            eq(questionAttempt.questionId, questionId),
          ),
        )
        .limit(1);
      return rows[0] ? toAttemptRow(rows[0]) : null;
    },

    async insertAttempt(row) {
      const inserted = await exec.insert(questionAttempt).values(row).returning();
      return toAttemptRow(inserted[0]);
    },

    async setAttemptMetacognition(attemptId, metacognition, nextReviewDay) {
      await exec
        .update(questionAttempt)
        .set({ metacognition, nextReviewDay })
        .where(eq(questionAttempt.id, attemptId));
    },

    async listAttempts(userId) {
      const rows = await exec
        .select()
        .from(questionAttempt)
        .where(eq(questionAttempt.userId, userId));
      return rows.map(toAttemptRow);
    },
  };
}

