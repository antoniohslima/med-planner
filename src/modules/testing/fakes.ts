/**
 * In-memory fakes implementing the repository/service ports, for unit-testing
 * module logic without a database. Not a test file (excluded from the vitest
 * glob) — imported by tests under each module's __tests__ directory.
 */
import { randomUUID } from 'node:crypto';

import { PROVISIONAL_REVIEW_INTERVAL_CONFIG } from '@/engine/review-intervals';

import type {
  DayPlanService,
  DayPlanView,
} from '@/modules/day-plan/day-plan.service';
import type {
  NewReview,
  ReviewLogRepository,
  ReviewLogRow,
} from '@/modules/review-log/review-log.repository';
import type {
  DayLedgerRow,
  StreakRepository,
  StreakStateRow,
} from '@/modules/streak/streak.repository';
import type { PlanItemRow, PlanItemStatus } from '@/modules/day-plan/day-plan.repository';
import type {
  SubjectProgressRepository,
  SubjectProgressRow,
} from '@/modules/subject-progress/subject-progress.repository';
import type {
  QuestionAttemptRow,
  QuestionBankRepository,
  QuestionCommentary,
  QuestionHighlightRow,
  QuestionNoteRow,
  QuestionRow,
  QuestionSessionRow,
} from '@/modules/question-bank/question-bank.repository';

export interface FakeStreakRepository extends StreakRepository {
  states: Map<string, StreakStateRow>;
  ledgers: Map<string, DayLedgerRow>;
}

const ledgerKey = (userId: string, day: string) => `${userId}|${day}`;

export function makeFakeStreakRepository(): FakeStreakRepository {
  const states = new Map<string, StreakStateRow>();
  const ledgers = new Map<string, DayLedgerRow>();
  return {
    states,
    ledgers,
    async getState(userId) {
      const state = states.get(userId);
      return state ? { ...state } : null;
    },
    async upsertState(state) {
      states.set(state.userId, { ...state });
    },
    async getLedger(userId, day) {
      const entry = ledgers.get(ledgerKey(userId, day));
      return entry ? { ...entry } : null;
    },
    async insertLedger(entry) {
      const key = ledgerKey(entry.userId, entry.logicalDay);
      if (!ledgers.has(key)) ledgers.set(key, { ...entry });
    },
    async setLedgerGoalMet(userId, day, goalMet) {
      const entry = ledgers.get(ledgerKey(userId, day));
      if (entry) entry.goalMet = goalMet;
    },
    async deleteLedger(userId, day) {
      ledgers.delete(ledgerKey(userId, day));
    },
  };
}

export interface FakeReviewLogRepository extends ReviewLogRepository {
  rows: ReviewLogRow[];
}

export function makeFakeReviewLogRepository(): FakeReviewLogRepository {
  const rows: ReviewLogRow[] = [];
  let sequence = 0;

  const find = (userId: string, key: string) =>
    rows.find((row) => row.userId === userId && row.idempotencyKey === key) ?? null;

  return {
    rows,
    async findByIdempotencyKey(userId, key) {
      const row = find(userId, key);
      return row ? { ...row } : null;
    },
    async insert(review: NewReview) {
      const existing = find(review.userId, review.idempotencyKey);
      if (existing) return { row: { ...existing }, created: false };
      const row: ReviewLogRow = {
        id: randomUUID(),
        ...review,
        createdAt: new Date(Date.now() + sequence++),
      };
      rows.push(row);
      return { row: { ...row }, created: true };
    },
    async existsForDay(userId, day) {
      return rows.some((row) => row.userId === userId && row.logicalDay === day);
    },
    async countByDaySince(userId, fromDay) {
      const counts = new Map<string, number>();
      for (const row of rows) {
        if (row.userId !== userId || row.logicalDay < fromDay) continue;
        counts.set(row.logicalDay, (counts.get(row.logicalDay) ?? 0) + 1);
      }
      return [...counts].map(([logicalDay, count]) => ({ logicalDay, count }));
    },
    async listBySubject(userId, subjectId) {
      return rows
        .filter((row) => row.userId === userId && row.subjectId === subjectId)
        .map((row) => ({ ...row }));
    },
    async findLastOfDay(userId, day) {
      const matching = rows.filter((row) => row.userId === userId && row.logicalDay === day);
      const last = matching.at(-1);
      return last ? { ...last } : null;
    },
    async deleteById(id) {
      const index = rows.findIndex((row) => row.id === id);
      if (index >= 0) rows.splice(index, 1);
    },
  };
}

export function makeFakeSubjectProgressRepository(): SubjectProgressRepository {
  const store = new Map<string, SubjectProgressRow>();
  const key = (userId: string, subjectId: string) => `${userId}|${subjectId}`;
  return {
    async get(userId, subjectId) {
      const row = store.get(key(userId, subjectId));
      return row ? { ...row } : null;
    },
    async getForSubjects(userId, subjectIds) {
      return subjectIds
        .map((id) => store.get(key(userId, id)))
        .filter((row): row is SubjectProgressRow => row !== undefined)
        .map((row) => ({ ...row }));
    },
    async upsert(row) {
      store.set(key(row.userId, row.subjectId), { ...row });
    },
  };
}

/**
 * A day-plan service backed by a fixed set of plan items. Only the methods
 * `registerBlock`/`undoLastReview` use are functional; the rest throw.
 */
export function makeFakeDayPlanService(seed: {
  planId: string;
  logicalDay: string;
  items: PlanItemRow[];
}): DayPlanService {
  const items = seed.items.map((item) => ({ ...item }));
  const notImplemented = (name: string) => () => {
    throw new Error(`FakeDayPlanService.${name} not implemented`);
  };
  const toView = (): DayPlanView => {
    const itemViews = items.map((item) => {
      const factors = (item.factors ?? {}) as {
        kind?: 'new' | 'review';
        subjectName?: string;
      };
      return {
        id: item.id,
        subjectId: item.subjectId,
        subjectName: factors.subjectName ?? item.subjectId,
        blocks: item.blocks,
        origin: item.origin,
        status: item.status,
        priority: 0,
        effectiveAccuracy: 0,
        daysSinceReview: 0,
        kind: factors.kind ?? 'new',
        whyToday: '',
        nextReviewInDays: PROVISIONAL_REVIEW_INTERVAL_CONFIG.unratedDays,
      };
    });
    const totalBlocks = itemViews.reduce((sum, item) => sum + item.blocks, 0);
    const doneBlocks = itemViews
      .filter((item) => item.status === 'done')
      .reduce((sum, item) => sum + item.blocks, 0);
    const pendingBlocks = itemViews
      .filter((item) => item.status === 'pending')
      .reduce((sum, item) => sum + item.blocks, 0);
    const questionsOf = (kind: 'new' | 'review', status?: PlanItemStatus) =>
      itemViews
        .filter((item) => item.kind === kind && (!status || item.status === status))
        .reduce((sum, item) => sum + item.blocks * 5, 0);
    return {
      planId: seed.planId,
      logicalDay: seed.logicalDay,
      items: itemViews,
      totalBlocks,
      doneBlocks,
      pendingBlocks,
      complete: itemViews.every((item) => item.status !== 'pending'),
      newQuestions: questionsOf('new'),
      reviewQuestions: questionsOf('review'),
      newDoneQuestions: questionsOf('new', 'done'),
      reviewDoneQuestions: questionsOf('review', 'done'),
    };
  };
  return {
    buildSnapshot: notImplemented('buildSnapshot') as DayPlanService['buildSnapshot'],
    async openDay(_userId, logicalDay) {
      if (logicalDay !== seed.logicalDay) return { ...emptyDayPlanView(seed.planId, logicalDay) };
      return toView();
    },
    async getPlanView(_userId, logicalDay) {
      if (logicalDay !== seed.logicalDay) return null;
      return toView();
    },
    async getItemsForDay(_userId, logicalDay) {
      if (logicalDay !== seed.logicalDay) return null;
      return { planId: seed.planId, items: items.map((item) => ({ ...item })) };
    },
    async setItemStatus(itemId, status: PlanItemStatus) {
      const item = items.find((candidate) => candidate.id === itemId);
      if (item) item.status = status;
    },
    async updateItemStatus(_userId, itemId, status: PlanItemStatus) {
      const item = items.find((candidate) => candidate.id === itemId);
      if (!item) return false;
      item.status = status;
      return true;
    },
    addSubjectToDay: notImplemented('addSubjectToDay') as DayPlanService['addSubjectToDay'],
  } satisfies DayPlanService;
}

/** Convenience: an empty day-plan view for assertions. */
export const emptyDayPlanView = (planId: string, logicalDay: string): DayPlanView => ({
  planId,
  logicalDay,
  items: [],
  totalBlocks: 0,
  doneBlocks: 0,
  pendingBlocks: 0,
  complete: false,
  newQuestions: 0,
  reviewQuestions: 0,
  newDoneQuestions: 0,
  reviewDoneQuestions: 0,
});

export interface FakeQuestionBankRepository extends QuestionBankRepository {
  questions: QuestionRow[];
  sessions: Map<string, QuestionSessionRow>;
  items: Map<string, string[]>;
  attempts: QuestionAttemptRow[];
  notes: QuestionNoteRow[];
  highlights: QuestionHighlightRow[];
  commentaries: Map<string, QuestionCommentary>;
}

export function makeFakeQuestionBankRepository(): FakeQuestionBankRepository {
  const questions: QuestionRow[] = [];
  const sessions = new Map<string, QuestionSessionRow>();
  const items = new Map<string, string[]>();
  const attempts: QuestionAttemptRow[] = [];
  const notes: QuestionNoteRow[] = [];
  const highlights: QuestionHighlightRow[] = [];
  const commentaries = new Map<string, QuestionCommentary>();
  let sequence = 0;
  const nextId = (prefix: string) => {
    sequence += 1;
    return `${prefix}-${sequence}`;
  };
  return {
    questions,
    sessions,
    items,
    attempts,
    notes,
    highlights,
    async listQuestions() {
      return questions.map((question) => ({ ...question }));
    },
    async getQuestion(questionId) {
      const found = questions.find((question) => question.id === questionId);
      return found ? { ...found } : null;
    },
    async listAnnulledQuestionIds() {
      return new Set(
        questions.filter((question) => question.status === 'annulled').map((question) => question.id),
      );
    },
    commentaries,
    async listCommentaries(questionIds) {
      return new Map(
        questionIds.flatMap((id) => {
          const commentary = commentaries.get(id);
          return commentary ? [[id, commentary] as const] : [];
        }),
      );
    },
    async insertQuestions(rows) {
      for (const row of rows) {
        if (!questions.some((question) => question.id === row.id)) questions.push({ ...row });
      }
    },
    async createSession(userId, filters, questionIds, startedAt, options) {
      const session: QuestionSessionRow = {
        id: nextId('session'),
        userId,
        filters,
        name: options?.name ?? null,
        kind: options?.kind ?? 'manual',
        logicalDay: options?.logicalDay ?? null,
        dayPlanId: options?.dayPlanId ?? null,
        totalQuestions: questionIds.length,
        status: 'in_progress',
        currentPosition: 0,
        elapsedSeconds: 0,
        lastResumedAt: startedAt,
        lastActivityAt: startedAt,
        createdAt: startedAt,
        finishedAt: null,
      };
      sessions.set(session.id, session);
      items.set(session.id, [...questionIds]);
      return { ...session };
    },
    async getSession(sessionId) {
      const session = sessions.get(sessionId);
      return session ? { ...session } : null;
    },
    async listSessionsByUser(userId) {
      return [...sessions.values()]
        .filter((session) => session.userId === userId)
        .sort((a, b) => b.lastActivityAt.getTime() - a.lastActivityAt.getTime())
        .map((session) => ({ ...session }));
    },
    async getSessionQuestionIds(sessionId) {
      return [...(items.get(sessionId) ?? [])];
    },
    async updateSession(sessionId, patch) {
      const session = sessions.get(sessionId);
      if (session) Object.assign(session, patch);
    },
    async getAttempt(sessionId, questionId) {
      const attempt = attempts.find(
        (candidate) => candidate.sessionId === sessionId && candidate.questionId === questionId,
      );
      return attempt ? { ...attempt } : null;
    },
    async insertAttempt(row) {
      const attempt: QuestionAttemptRow = {
        id: nextId('attempt'),
        ...row,
        createdAt: row.createdAt ?? new Date(Date.now() + sequence),
      };
      attempts.push(attempt);
      return { ...attempt };
    },
    async setAttemptMetacognition(attemptId, metacognition, nextReviewDay) {
      const attempt = attempts.find((candidate) => candidate.id === attemptId);
      if (attempt) {
        attempt.metacognition = metacognition;
        attempt.nextReviewDay = nextReviewDay;
      }
    },
    async listAttempts(userId) {
      return attempts
        .filter((attempt) => attempt.userId === userId)
        .map((attempt) => ({ ...attempt }));
    },
    async listSubjectQuestionCounts(userId) {
      const countsBySubject = new Map<
        string,
        { questionIds: Set<string>; doneQuestionIds: Set<string>; attempts: number; correctAttempts: number }
      >();
      const validQuestions = questions.filter((question) => question.status === 'valid');
      for (const question of validQuestions) {
        const counts = countsBySubject.get(question.subjectId) ?? {
          questionIds: new Set<string>(),
          doneQuestionIds: new Set<string>(),
          attempts: 0,
          correctAttempts: 0,
        };
        counts.questionIds.add(question.id);
        for (const attempt of attempts) {
          if (attempt.userId !== userId || attempt.questionId !== question.id) continue;
          counts.doneQuestionIds.add(question.id);
          counts.attempts += 1;
          if (attempt.correct) counts.correctAttempts += 1;
        }
        countsBySubject.set(question.subjectId, counts);
      }
      return [...countsBySubject.entries()].map(([subjectId, counts]) => ({
        subjectId,
        totalQuestions: counts.questionIds.size,
        doneQuestions: counts.doneQuestionIds.size,
        attempts: counts.attempts,
        correctAttempts: counts.correctAttempts,
      }));
    },
    async listNotes(userId) {
      return notes
        .filter((note) => note.userId === userId)
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .map((note) => ({ ...note }));
    },
    async insertNote(row) {
      const note: QuestionNoteRow = { id: nextId('note'), ...row };
      notes.push(note);
      return { ...note };
    },
    async updateNote(userId, noteId, body, updatedAt) {
      const note = notes.find(
        (candidate) => candidate.id === noteId && candidate.userId === userId,
      );
      if (!note) return null;
      note.body = body;
      note.updatedAt = updatedAt;
      return { ...note };
    },
    async deleteNote(userId, noteId) {
      const index = notes.findIndex(
        (candidate) => candidate.id === noteId && candidate.userId === userId,
      );
      if (index < 0) return false;
      notes.splice(index, 1);
      return true;
    },
    async listHighlights(userId) {
      return highlights
        .filter((highlight) => highlight.userId === userId)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map((highlight) => ({ ...highlight }));
    },
    async insertHighlight(row) {
      const highlight: QuestionHighlightRow = { id: nextId('highlight'), ...row };
      highlights.push(highlight);
      return { ...highlight };
    },
    async deleteHighlight(userId, highlightId) {
      const index = highlights.findIndex(
        (candidate) => candidate.id === highlightId && candidate.userId === userId,
      );
      if (index < 0) return false;
      highlights.splice(index, 1);
      return true;
    },
  };
}
