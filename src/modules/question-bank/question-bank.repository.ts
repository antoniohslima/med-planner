import { and, asc, desc, eq } from 'drizzle-orm';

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

export type QuestionSessionStatus = 'in_progress' | 'paused' | 'finished';

export interface QuestionSessionRow {
  id: string;
  userId: string;
  filters: Record<string, unknown>;
  totalQuestions: number;
  status: QuestionSessionStatus;
  currentPosition: number;
  elapsedSeconds: number;
  lastResumedAt: Date | null;
  lastActivityAt: Date;
  createdAt: Date;
  finishedAt: Date | null;
}

export interface QuestionSessionPatch {
  status?: QuestionSessionStatus;
  currentPosition?: number;
  elapsedSeconds?: number;
  lastResumedAt?: Date | null;
  lastActivityAt?: Date;
  finishedAt?: Date | null;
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
  durationSeconds: number | null;
}

export interface QuestionBankRepository {
  listQuestions(): Promise<QuestionRow[]>;
  insertQuestions(rows: QuestionRow[]): Promise<void>;
  createSession(
    userId: string,
    filters: Record<string, unknown>,
    questionIds: string[],
    startedAt: Date,
  ): Promise<QuestionSessionRow>;
  getSession(sessionId: string): Promise<QuestionSessionRow | null>;
  listSessionsByUser(userId: string): Promise<QuestionSessionRow[]>;
  getSessionQuestionIds(sessionId: string): Promise<string[]>;
  updateSession(sessionId: string, patch: QuestionSessionPatch): Promise<void>;
  getAttempt(sessionId: string, questionId: string): Promise<QuestionAttemptRow | null>;
  /** Returns null when an attempt for (sessionId, questionId) already exists. */
  insertAttempt(row: Omit<QuestionAttemptRow, 'id'>): Promise<QuestionAttemptRow | null>;
  setAttemptMetacognition(
    attemptId: string,
    metacognition: Metacognition,
    nextReviewDay: string,
  ): Promise<void>;
  listAttempts(userId: string): Promise<QuestionAttemptRow[]>;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function toSessionRow(row: typeof questionSession.$inferSelect): QuestionSessionRow {
  return {
    id: row.id,
    userId: row.userId,
    filters: (row.filters ?? {}) as Record<string, unknown>,
    totalQuestions: row.totalQuestions,
    status: row.status,
    currentPosition: row.currentPosition,
    elapsedSeconds: row.elapsedSeconds,
    lastResumedAt: row.lastResumedAt,
    lastActivityAt: row.lastActivityAt,
    createdAt: row.createdAt,
    finishedAt: row.finishedAt,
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
    durationSeconds: row.durationSeconds,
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

    async createSession(userId, filters, questionIds, startedAt) {
      const inserted = await exec
        .insert(questionSession)
        .values({
          userId,
          filters,
          totalQuestions: questionIds.length,
          lastResumedAt: startedAt,
          lastActivityAt: startedAt,
        })
        .returning();
      const session = inserted[0];
      if (questionIds.length === 0) return toSessionRow(session);
      await exec.insert(questionSessionItem).values(
        questionIds.map((questionId, position) => ({
          sessionId: session.id,
          questionId,
          position,
        })),
      );
      return toSessionRow(session);
    },

    async getSession(sessionId) {
      // Non-UUID ids would make Postgres throw (invalid uuid syntax) → treat as not found.
      if (!UUID_PATTERN.test(sessionId)) return null;
      const rows = await exec
        .select()
        .from(questionSession)
        .where(eq(questionSession.id, sessionId))
        .limit(1);
      return rows[0] ? toSessionRow(rows[0]) : null;
    },

    async listSessionsByUser(userId) {
      const rows = await exec
        .select()
        .from(questionSession)
        .where(eq(questionSession.userId, userId))
        .orderBy(desc(questionSession.lastActivityAt));
      return rows.map(toSessionRow);
    },

    async getSessionQuestionIds(sessionId) {
      const rows = await exec
        .select()
        .from(questionSessionItem)
        .where(eq(questionSessionItem.sessionId, sessionId))
        .orderBy(asc(questionSessionItem.position));
      return rows.map((row) => row.questionId);
    },

    async updateSession(sessionId, patch) {
      await exec
        .update(questionSession)
        .set(patch)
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
      const inserted = await exec
        .insert(questionAttempt)
        .values(row)
        .onConflictDoNothing({ target: [questionAttempt.sessionId, questionAttempt.questionId] })
        .returning();
      return inserted[0] ? toAttemptRow(inserted[0]) : null;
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

