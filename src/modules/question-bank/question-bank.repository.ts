import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import type { SubjectQuestionCounts } from '@/engine/area-question-progress';
import type { Metacognition, StoredMetacognition } from '@/engine/question-selection';
import {
  type QuestionCommentary,
  question,
  questionAttempt,
  questionHighlight,
  questionNote,
  questionSession,
  questionSessionItem,
} from '@/db/schema';

export type QuestionStatus = 'valid' | 'annulled' | 'outdated' | 'problematic';
export type QuestionAnswerKey = 'final' | 'preliminary';
export type { Metacognition, QuestionCommentary, StoredMetacognition };

export interface QuestionRow {
  id: string;
  subjectId: string;
  statement: string;
  alternatives: string[];
  correctAlternative: number;
  process: string | null;
  institution: string | null;
  board: string | null;
  year: number | null;
  examType: 'R1' | 'R+';
  status: QuestionStatus;
  comment: string | null;
  acceptedAlternatives: number[] | null;
  answerKey: QuestionAnswerKey;
  source: 'example' | 'imported';
}

export type QuestionSessionStatus = 'in_progress' | 'paused' | 'finished';
export type QuestionSessionKind = 'manual' | 'guided_day';

export interface QuestionSessionRow {
  id: string;
  userId: string;
  filters: Record<string, unknown>;
  name: string | null;
  kind: QuestionSessionKind;
  logicalDay: string | null;
  dayPlanId: string | null;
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
  metacognition: StoredMetacognition | null;
  logicalDay: string;
  nextReviewDay: string | null;
  durationSeconds: number | null;
  createdAt: Date;
}

export interface QuestionNoteRow {
  id: string;
  userId: string;
  questionId: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
}

export type QuestionHighlightField = 'statement' | 'alternative';
export type QuestionHighlightColor = 'yellow' | 'green' | 'pink' | 'blue';

export interface QuestionHighlightRow {
  id: string;
  userId: string;
  questionId: string;
  field: QuestionHighlightField;
  alternativeIndex: number | null;
  startOffset: number;
  endOffset: number;
  color: QuestionHighlightColor;
  createdAt: Date;
}

export interface QuestionBankRepository {
  listQuestions(): Promise<QuestionRow[]>;
  getQuestion(questionId: string): Promise<QuestionRow | null>;
  listAnnulledQuestionIds(): Promise<Set<string>>;
  listCommentaries(questionIds: string[]): Promise<Map<string, QuestionCommentary>>;
  insertQuestions(rows: QuestionRow[]): Promise<void>;
  createSession(
    userId: string,
    filters: Record<string, unknown>,
    questionIds: string[],
    startedAt: Date,
    options?: {
      name?: string | null;
      kind?: QuestionSessionKind;
      logicalDay?: string | null;
      dayPlanId?: string | null;
    },
  ): Promise<QuestionSessionRow>;
  getSession(sessionId: string): Promise<QuestionSessionRow | null>;
  listSessionsByUser(userId: string): Promise<QuestionSessionRow[]>;
  getSessionQuestionIds(sessionId: string): Promise<string[]>;
  updateSession(sessionId: string, patch: QuestionSessionPatch): Promise<void>;
  getAttempt(sessionId: string, questionId: string): Promise<QuestionAttemptRow | null>;
  /** Returns null when an attempt for (sessionId, questionId) already exists. */
  insertAttempt(
    row: Omit<QuestionAttemptRow, 'id' | 'createdAt'> & { createdAt?: Date },
  ): Promise<QuestionAttemptRow | null>;
  setAttemptMetacognition(
    attemptId: string,
    metacognition: Metacognition,
    nextReviewDay: string,
  ): Promise<void>;
  listAttempts(userId: string): Promise<QuestionAttemptRow[]>;
  listSubjectQuestionCounts(userId: string): Promise<SubjectQuestionCounts[]>;
  listNotes(userId: string): Promise<QuestionNoteRow[]>;
  insertNote(row: Omit<QuestionNoteRow, 'id'>): Promise<QuestionNoteRow>;
  updateNote(
    userId: string,
    noteId: string,
    body: string,
    updatedAt: Date,
  ): Promise<QuestionNoteRow | null>;
  deleteNote(userId: string, noteId: string): Promise<boolean>;
  listHighlights(userId: string): Promise<QuestionHighlightRow[]>;
  insertHighlight(row: Omit<QuestionHighlightRow, 'id'>): Promise<QuestionHighlightRow>;
  deleteHighlight(userId: string, highlightId: string): Promise<boolean>;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const questionRowColumns = {
  id: question.id,
  subjectId: question.subjectId,
  statement: question.statement,
  alternatives: question.alternatives,
  correctAlternative: question.correctAlternative,
  process: question.process,
  institution: question.institution,
  board: question.board,
  year: question.year,
  examType: question.examType,
  status: question.status,
  comment: question.comment,
  acceptedAlternatives: question.acceptedAlternatives,
  answerKey: question.answerKey,
  source: question.source,
};

function toQuestionRow(
  row: Omit<typeof question.$inferSelect, 'commentary' | 'createdAt'>,
): QuestionRow {
  return {
    id: row.id,
    subjectId: row.subjectId,
    statement: row.statement,
    alternatives: row.alternatives,
    correctAlternative: row.correctAlternative,
    process: row.process,
    institution: row.institution,
    board: row.board,
    year: row.year,
    examType: row.examType,
    status: row.status,
    comment: row.comment,
    acceptedAlternatives: row.acceptedAlternatives ?? null,
    answerKey: row.answerKey,
    source: row.source,
  };
}

function toSessionRow(row: typeof questionSession.$inferSelect): QuestionSessionRow {
  return {
    id: row.id,
    userId: row.userId,
    filters: (row.filters ?? {}) as Record<string, unknown>,
    name: row.name,
    kind: row.kind,
    logicalDay: row.logicalDay,
    dayPlanId: row.dayPlanId,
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
    createdAt: row.createdAt,
  };
}

function toNoteRow(row: typeof questionNote.$inferSelect): QuestionNoteRow {
  return {
    id: row.id,
    userId: row.userId,
    questionId: row.questionId,
    body: row.body,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toHighlightRow(row: typeof questionHighlight.$inferSelect): QuestionHighlightRow {
  return {
    id: row.id,
    userId: row.userId,
    questionId: row.questionId,
    field: row.field,
    alternativeIndex: row.alternativeIndex,
    startOffset: row.startOffset,
    endOffset: row.endOffset,
    color: row.color,
    createdAt: row.createdAt,
  };
}

export function createQuestionBankRepository(exec: Executor): QuestionBankRepository {
  return {
    async listQuestions() {
      const rows = await exec.select(questionRowColumns).from(question);
      return rows.map(toQuestionRow);
    },

    async getQuestion(questionId) {
      const [row] = await exec
        .select(questionRowColumns)
        .from(question)
        .where(eq(question.id, questionId))
        .limit(1);
      return row ? toQuestionRow(row) : null;
    },

    async listAnnulledQuestionIds() {
      const rows = await exec
        .select({ id: question.id })
        .from(question)
        .where(eq(question.status, 'annulled'));
      return new Set(rows.map((row) => row.id));
    },

    async listCommentaries(questionIds) {
      const uniqueIds = [...new Set(questionIds)];
      if (uniqueIds.length === 0) return new Map();
      const rows = await exec
        .select({ id: question.id, commentary: question.commentary })
        .from(question)
        .where(inArray(question.id, uniqueIds));
      return new Map(
        rows.flatMap((row) => (row.commentary ? [[row.id, row.commentary] as const] : [])),
      );
    },

    async insertQuestions(rows) {
      if (rows.length === 0) return;
      await exec.insert(question).values(rows).onConflictDoNothing();
    },

    async createSession(userId, filters, questionIds, startedAt, options) {
      const inserted = await exec
        .insert(questionSession)
        .values({
          userId,
          filters,
          name: options?.name ?? null,
          kind: options?.kind ?? 'manual',
          logicalDay: options?.logicalDay ?? null,
          dayPlanId: options?.dayPlanId ?? null,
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

    async listSubjectQuestionCounts(userId) {
      return exec
        .select({
          subjectId: question.subjectId,
          totalQuestions: sql<number>`count(distinct ${question.id})::int`,
          doneQuestions: sql<number>`count(distinct ${questionAttempt.questionId})::int`,
          attempts: sql<number>`count(${questionAttempt.id})::int`,
          correctAttempts: sql<number>`(count(${questionAttempt.id}) filter (where ${questionAttempt.correct}))::int`,
        })
        .from(question)
        .leftJoin(
          questionAttempt,
          and(eq(questionAttempt.questionId, question.id), eq(questionAttempt.userId, userId)),
        )
        .where(eq(question.status, 'valid'))
        .groupBy(question.subjectId);
    },

    async listNotes(userId) {
      const rows = await exec
        .select()
        .from(questionNote)
        .where(eq(questionNote.userId, userId))
        .orderBy(desc(questionNote.updatedAt));
      return rows.map(toNoteRow);
    },

    async insertNote(row) {
      const inserted = await exec.insert(questionNote).values(row).returning();
      return toNoteRow(inserted[0]);
    },

    async updateNote(userId, noteId, body, updatedAt) {
      const updated = await exec
        .update(questionNote)
        .set({ body, updatedAt })
        .where(and(eq(questionNote.id, noteId), eq(questionNote.userId, userId)))
        .returning();
      return updated[0] ? toNoteRow(updated[0]) : null;
    },

    async deleteNote(userId, noteId) {
      const deleted = await exec
        .delete(questionNote)
        .where(and(eq(questionNote.id, noteId), eq(questionNote.userId, userId)))
        .returning({ id: questionNote.id });
      return deleted.length > 0;
    },

    async listHighlights(userId) {
      const rows = await exec
        .select()
        .from(questionHighlight)
        .where(eq(questionHighlight.userId, userId))
        .orderBy(asc(questionHighlight.createdAt));
      return rows.map(toHighlightRow);
    },

    async insertHighlight(row) {
      const inserted = await exec.insert(questionHighlight).values(row).returning();
      return toHighlightRow(inserted[0]);
    },

    async deleteHighlight(userId, highlightId) {
      const deleted = await exec
        .delete(questionHighlight)
        .where(
          and(eq(questionHighlight.id, highlightId), eq(questionHighlight.userId, userId)),
        )
        .returning({ id: questionHighlight.id });
      return deleted.length > 0;
    },
  };
}

