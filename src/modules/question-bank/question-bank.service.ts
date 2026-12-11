import { TARGET_INTERVALS } from '@/engine/calculate-priority';
import type { SubjectSnapshot } from '@/engine/types';
import { addDays } from '@/shared/logical-clock';

import type { AccountService } from '@/modules/account/account.service';
import type { CatalogService } from '@/modules/catalog/catalog.service';
import type { SubjectProgressService } from '@/modules/subject-progress/subject-progress.service';

import { EXAMPLE_QUESTIONS } from './example-questions';
import type {
  Metacognition,
  QuestionAttemptRow,
  QuestionBankRepository,
  QuestionRow,
  QuestionSessionPatch,
  QuestionSessionRow,
  QuestionSessionStatus,
  QuestionStatus,
} from './question-bank.repository';

export const NOT_CONFIDENT_REVIEW_DAYS = 7;
export const SESSION_INACTIVITY_PAUSE_MINUTES = 60;
export const MAX_QUESTION_DURATION_SECONDS = 7200;

/** Thrown by createSession when no question matches the requested filters. */
export class NoQuestionsMatchError extends Error {
  constructor() {
    super('no_questions_match');
    this.name = 'NoQuestionsMatchError';
  }
}

export interface SessionFiltersInput {
  subjectIds: string[];
  institution?: string | null;
  year?: number | null;
  includeAnnulled: boolean;
  includeOutdated: boolean;
  includeProblematic: boolean;
  quantity: number;
}

export interface QuestionView {
  id: string;
  subjectId: string;
  subjectName: string;
  subjectPath: string;
  statement: string;
  alternatives: string[];
  institution: string;
  board: string | null;
  year: number | null;
  examType: 'R1' | 'R+';
  status: QuestionStatus;
  source: 'example' | 'imported';
  answered: boolean;
  chosenAlternative: number | null;
  correct: boolean | null;
  correctAlternative: number | null;
  comment: string | null;
  metacognition: Metacognition | null;
  nextReviewDay: string | null;
}

export interface SessionView {
  id: string;
  status: QuestionSessionStatus;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  currentPosition: number;
  elapsedSeconds: number;
  averageSecondsPerQuestion: number;
  lastActivityAt: string;
  questions: QuestionView[];
}

export interface OngoingSessionView {
  id: string;
  status: QuestionSessionStatus;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  currentPosition: number;
  elapsedSeconds: number;
  averageSecondsPerQuestion: number;
  lastActivityAt: string;
  createdAt: string;
}

export interface AnswerResult {
  correct: boolean;
  correctAlternative: number;
  comment: string | null;
  nextReviewDay: string;
  answeredCount: number;
  totalQuestions: number;
  finished: boolean;
}

export interface QuestionBankFilters {
  institutions: string[];
  years: number[];
  totalQuestions: number;
  exampleQuestions: number;
}

export interface StatisticsBucket {
  key: string;
  label: string;
  attempted: number;
  correct: number;
  accuracy: number;
}

export interface QuestionBankStatistics {
  totalAttempted: number;
  totalCorrect: number;
  bySubject: StatisticsBucket[];
  byInstitution: StatisticsBucket[];
}

export interface QuestionBankServiceDeps {
  repository: QuestionBankRepository;
  catalog: CatalogService;
  subjectProgress: SubjectProgressService;
  account: AccountService;
  now: () => Date;
  logicalDayFor: (userId: string) => Promise<string>;
}

export interface QuestionBankService {
  getFilters(): Promise<QuestionBankFilters>;
  createSession(userId: string, input: SessionFiltersInput): Promise<SessionView>;
  getSession(userId: string, sessionId: string): Promise<SessionView | null>;
  listOngoingSessions(userId: string): Promise<OngoingSessionView[]>;
  pauseSession(
    userId: string,
    sessionId: string,
    currentPosition?: number | null,
  ): Promise<SessionView | null>;
  resumeSession(userId: string, sessionId: string): Promise<SessionView | null>;
  answerQuestion(
    userId: string,
    sessionId: string,
    questionId: string,
    chosenAlternative: number,
    durationSeconds?: number | null,
  ): Promise<AnswerResult | null>;
  registerMetacognition(
    userId: string,
    sessionId: string,
    questionId: string,
    metacognition: Metacognition,
  ): Promise<{ nextReviewDay: string } | null>;
  getStatistics(userId: string): Promise<QuestionBankStatistics>;
}

export function allowedStatuses(input: {
  includeAnnulled: boolean;
  includeOutdated: boolean;
  includeProblematic: boolean;
}): QuestionStatus[] {
  const statuses: QuestionStatus[] = ['valid'];
  if (input.includeAnnulled) statuses.push('annulled');
  if (input.includeOutdated) statuses.push('outdated');
  if (input.includeProblematic) statuses.push('problematic');
  return statuses;
}

export function selectQuestions(
  questions: QuestionRow[],
  input: SessionFiltersInput,
  leafSubjectIds: Set<string> | null,
): QuestionRow[] {
  const statuses = new Set(allowedStatuses(input));
  return questions.filter((question) => {
    if (!statuses.has(question.status)) return false;
    if (leafSubjectIds !== null && !leafSubjectIds.has(question.subjectId)) return false;
    if (input.institution && question.institution !== input.institution) return false;
    if (input.year !== null && input.year !== undefined && question.year !== input.year) {
      return false;
    }
    return true;
  });
}

export function nextReviewDayFor(
  logicalDay: string,
  metacognition: Metacognition | null,
  weight: SubjectSnapshot['weight'],
): string {
  if (metacognition === 'confident_correct') {
    return addDays(logicalDay, TARGET_INTERVALS[weight]);
  }
  return addDays(logicalDay, NOT_CONFIDENT_REVIEW_DAYS);
}

export function metacognitionMatchesResult(
  metacognition: Metacognition,
  correct: boolean,
): boolean {
  return correct
    ? metacognition === 'confident_correct' || metacognition === 'lucky_correct'
    : metacognition === 'concept_error' || metacognition === 'distraction_error';
}

export function sessionElapsedSeconds(
  session: Pick<QuestionSessionRow, 'status' | 'elapsedSeconds' | 'lastResumedAt'>,
  now: Date,
): number {
  if (session.status !== 'in_progress' || session.lastResumedAt === null) {
    return session.elapsedSeconds;
  }
  const runningSeconds = Math.floor((now.getTime() - session.lastResumedAt.getTime()) / 1000);
  return session.elapsedSeconds + Math.max(0, runningSeconds);
}

export function averageSecondsPerQuestion(
  attempts: Pick<QuestionAttemptRow, 'durationSeconds'>[],
  elapsedSeconds: number,
): number {
  const durations = attempts
    .map((attempt) => attempt.durationSeconds)
    .filter((duration): duration is number => duration !== null);
  if (durations.length > 0) {
    return Math.round(durations.reduce((sum, duration) => sum + duration, 0) / durations.length);
  }
  if (attempts.length > 0) return Math.round(elapsedSeconds / attempts.length);
  return 0;
}

export function clampDurationSeconds(durationSeconds: number | null | undefined): number | null {
  if (durationSeconds === null || durationSeconds === undefined) return null;
  if (!Number.isFinite(durationSeconds)) return null;
  return Math.min(MAX_QUESTION_DURATION_SECONDS, Math.max(0, Math.round(durationSeconds)));
}

export function clampPosition(position: number, totalQuestions: number): number {
  return Math.min(Math.max(0, totalQuestions), Math.max(0, Math.round(position)));
}

function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

const clampWeight = (weight: number): SubjectSnapshot['weight'] =>
  Math.min(5, Math.max(1, Math.round(weight))) as SubjectSnapshot['weight'];

export function createQuestionBankService(deps: QuestionBankServiceDeps): QuestionBankService {
  const { repository, catalog, subjectProgress } = deps;

  async function ensureExampleQuestions(): Promise<QuestionRow[]> {
    const existing = await repository.listQuestions();
    if (existing.some((question) => question.source === 'example')) return existing;
    const rows: QuestionRow[] = EXAMPLE_QUESTIONS.map((question) => ({
      id: question.id,
      subjectId: question.subjectId,
      statement: question.statement,
      alternatives: question.alternatives,
      correctAlternative: question.correctAlternative,
      institution: 'Exemplo Pulso',
      board: null,
      year: null,
      examType: 'R1',
      status: 'valid',
      comment: question.comment,
      source: 'example',
    }));
    await repository.insertQuestions(rows);
    return repository.listQuestions();
  }

  async function subjectContext(): Promise<{
    labels: Map<string, string>;
    ancestors: Map<string, string[]>;
    weights: Map<string, SubjectSnapshot['weight']>;
    leafIds: Set<string>;
  }> {
    const version = await catalog.getCurrentVersion();
    if (version === null) {
      return { labels: new Map(), ancestors: new Map(), weights: new Map(), leafIds: new Set() };
    }
    const [labels, ancestors, subjects] = await Promise.all([
      catalog.getNodeLabels(version),
      catalog.getAncestorMap(version),
      catalog.getActiveSubjects(version),
    ]);
    return {
      labels,
      ancestors,
      weights: new Map(subjects.map((subject) => [subject.subjectId, clampWeight(subject.weight)])),
      leafIds: new Set(subjects.map((subject) => subject.subjectId)),
    };
  }

  function toQuestionView(
    question: QuestionRow,
    context: Awaited<ReturnType<typeof subjectContext>>,
    attempt: {
      chosenAlternative: number;
      correct: boolean;
      metacognition: Metacognition | null;
      nextReviewDay: string | null;
    } | null,
  ): QuestionView {
    const ancestorIds = context.ancestors.get(question.subjectId) ?? [];
    const path = [...ancestorIds]
      .reverse()
      .map((id) => context.labels.get(id) ?? id)
      .join(' › ');
    return {
      id: question.id,
      subjectId: question.subjectId,
      subjectName: context.labels.get(question.subjectId) ?? question.subjectId,
      subjectPath: path,
      statement: question.statement,
      alternatives: question.alternatives,
      institution: question.institution,
      board: question.board,
      year: question.year,
      examType: question.examType,
      status: question.status,
      source: question.source,
      answered: attempt !== null,
      chosenAlternative: attempt?.chosenAlternative ?? null,
      correct: attempt?.correct ?? null,
      correctAlternative: attempt === null ? null : question.correctAlternative,
      comment: attempt === null ? null : question.comment,
      metacognition: attempt?.metacognition ?? null,
      nextReviewDay: attempt?.nextReviewDay ?? null,
    };
  }

  async function settleSession(session: QuestionSessionRow): Promise<QuestionSessionRow> {
    const now = deps.now();
    const inactiveMilliseconds = now.getTime() - session.lastActivityAt.getTime();
    if (
      session.status !== 'in_progress' ||
      session.lastResumedAt === null ||
      inactiveMilliseconds <= SESSION_INACTIVITY_PAUSE_MINUTES * 60_000
    ) {
      return session;
    }
    const activeSeconds = Math.max(
      0,
      Math.floor((session.lastActivityAt.getTime() - session.lastResumedAt.getTime()) / 1000),
    );
    const settled: QuestionSessionRow = {
      ...session,
      status: 'paused',
      elapsedSeconds: session.elapsedSeconds + activeSeconds,
      lastResumedAt: null,
    };
    await repository.updateSession(session.id, {
      status: settled.status,
      elapsedSeconds: settled.elapsedSeconds,
      lastResumedAt: null,
    });
    return settled;
  }

  /**
   * Registers user activity on a session: settles an inactivity gap first (so idle time
   * never reaches elapsedSeconds), then makes sure the clock is running again. Also heals
   * sessions with no running clock (lastResumedAt null while in_progress).
   */
  async function activateSession(session: QuestionSessionRow): Promise<QuestionSessionRow> {
    if (session.status === 'finished') return session;
    const settled = await settleSession(session);
    const now = deps.now();
    const patch: QuestionSessionPatch =
      settled.status === 'paused' || settled.lastResumedAt === null
        ? { status: 'in_progress', lastResumedAt: now, lastActivityAt: now }
        : { lastActivityAt: now };
    await repository.updateSession(settled.id, patch);
    return { ...settled, ...patch };
  }

  async function sessionView(userId: string, sessionId: string): Promise<SessionView | null> {
    const stored = await repository.getSession(sessionId);
    if (!stored || stored.userId !== userId) return null;
    const session = await settleSession(stored);
    const [questionIds, allQuestions, attempts, context] = await Promise.all([
      repository.getSessionQuestionIds(sessionId),
      repository.listQuestions(),
      repository.listAttempts(userId),
      subjectContext(),
    ]);
    const questionById = new Map(allQuestions.map((question) => [question.id, question]));
    const sessionAttempts = attempts.filter((attempt) => attempt.sessionId === sessionId);
    const attemptByQuestion = new Map(
      sessionAttempts.map((attempt) => [attempt.questionId, attempt]),
    );
    const questions = questionIds
      .map((questionId) => questionById.get(questionId))
      .filter((question): question is QuestionRow => question !== undefined)
      .map((question) => toQuestionView(question, context, attemptByQuestion.get(question.id) ?? null));
    const elapsedSeconds = sessionElapsedSeconds(session, deps.now());
    return {
      id: session.id,
      status: session.status,
      totalQuestions: session.totalQuestions,
      answeredCount: questions.filter((question) => question.answered).length,
      correctCount: questions.filter((question) => question.correct === true).length,
      currentPosition: clampPosition(session.currentPosition, session.totalQuestions),
      elapsedSeconds,
      averageSecondsPerQuestion: averageSecondsPerQuestion(sessionAttempts, elapsedSeconds),
      lastActivityAt: session.lastActivityAt.toISOString(),
      questions,
    };
  }

  return {
    async getFilters() {
      const questions = await ensureExampleQuestions();
      return {
        institutions: [...new Set(questions.map((question) => question.institution))].sort(
          (a, b) => a.localeCompare(b, 'pt-BR'),
        ),
        years: [
          ...new Set(
            questions
              .map((question) => question.year)
              .filter((year): year is number => year !== null),
          ),
        ].sort((a, b) => b - a),
        totalQuestions: questions.length,
        exampleQuestions: questions.filter((question) => question.source === 'example').length,
      };
    },

    async createSession(userId, input) {
      const questions = await ensureExampleQuestions();
      const context = await subjectContext();
      let leafSubjectIds: Set<string> | null = null;
      if (input.subjectIds.length > 0) {
        const selected = new Set(input.subjectIds);
        leafSubjectIds = new Set(
          [...context.leafIds].filter(
            (leafId) =>
              selected.has(leafId) ||
              (context.ancestors.get(leafId) ?? []).some((ancestor) => selected.has(ancestor)),
          ),
        );
        for (const subjectId of input.subjectIds) leafSubjectIds.add(subjectId);
      }
      const quantity = Math.min(100, Math.max(1, Math.round(input.quantity)));
      const selected = shuffled(selectQuestions(questions, input, leafSubjectIds)).slice(
        0,
        quantity,
      );
      // Never persist an empty session: it would sit forever in "Questões em andamento".
      if (selected.length === 0) throw new NoQuestionsMatchError();
      const session = await repository.createSession(
        userId,
        { ...input },
        selected.map((question) => question.id),
        deps.now(),
      );
      const view = await sessionView(userId, session.id);
      return view!;
    },

    getSession(userId, sessionId) {
      return sessionView(userId, sessionId);
    },

    async listOngoingSessions(userId) {
      const [storedSessions, attempts] = await Promise.all([
        repository.listSessionsByUser(userId),
        repository.listAttempts(userId),
      ]);
      const attemptsBySession = new Map<string, QuestionAttemptRow[]>();
      for (const attempt of attempts) {
        if (attempt.sessionId === null) continue;
        const group = attemptsBySession.get(attempt.sessionId) ?? [];
        group.push(attempt);
        attemptsBySession.set(attempt.sessionId, group);
      }
      const ongoing: OngoingSessionView[] = [];
      for (const stored of storedSessions) {
        if (stored.status === 'finished') continue;
        const session = await settleSession(stored);
        const sessionAttempts = attemptsBySession.get(session.id) ?? [];
        const elapsedSeconds = sessionElapsedSeconds(session, deps.now());
        ongoing.push({
          id: session.id,
          status: session.status,
          totalQuestions: session.totalQuestions,
          answeredCount: sessionAttempts.length,
          correctCount: sessionAttempts.filter((attempt) => attempt.correct).length,
          currentPosition: clampPosition(session.currentPosition, session.totalQuestions),
          elapsedSeconds,
          averageSecondsPerQuestion: averageSecondsPerQuestion(sessionAttempts, elapsedSeconds),
          lastActivityAt: session.lastActivityAt.toISOString(),
          createdAt: session.createdAt.toISOString(),
        });
      }
      return ongoing;
    },

    async pauseSession(userId, sessionId, currentPosition) {
      const stored = await repository.getSession(sessionId);
      if (!stored || stored.userId !== userId) return null;
      const session = await settleSession(stored);
      if (session.status === 'in_progress') {
        const now = deps.now();
        await repository.updateSession(sessionId, {
          status: 'paused',
          elapsedSeconds: sessionElapsedSeconds(session, now),
          lastResumedAt: null,
          lastActivityAt: now,
          currentPosition:
            currentPosition === null || currentPosition === undefined
              ? session.currentPosition
              : clampPosition(currentPosition, session.totalQuestions),
        });
      }
      return sessionView(userId, sessionId);
    },

    async resumeSession(userId, sessionId) {
      const stored = await repository.getSession(sessionId);
      if (!stored || stored.userId !== userId) return null;
      await activateSession(stored);
      return sessionView(userId, sessionId);
    },

    async answerQuestion(userId, sessionId, questionId, chosenAlternative, durationSeconds) {
      const stored = await repository.getSession(sessionId);
      if (!stored || stored.userId !== userId) return null;
      const questionIds = await repository.getSessionQuestionIds(sessionId);
      if (!questionIds.includes(questionId)) return null;
      const questions = await repository.listQuestions();
      const question = questions.find((candidate) => candidate.id === questionId);
      if (!question) return null;
      const session = await activateSession(stored);

      const existing = await repository.getAttempt(sessionId, questionId);
      const logicalDay = await deps.logicalDayFor(userId);
      const context = await subjectContext();
      const weight = context.weights.get(question.subjectId) ?? 3;

      let attempt = existing;
      if (!attempt) {
        const correct = chosenAlternative === question.correctAlternative;
        const nextReviewDay = nextReviewDayFor(logicalDay, null, weight);
        const inserted = await repository.insertAttempt({
          userId,
          sessionId,
          questionId,
          subjectId: question.subjectId,
          chosenAlternative,
          correct,
          metacognition: null,
          logicalDay,
          nextReviewDay,
          durationSeconds: clampDurationSeconds(durationSeconds),
        });
        if (inserted) {
          attempt = inserted;
          await subjectProgress.applyQuestionAttempt(
            userId,
            question.subjectId,
            correct,
            logicalDay,
            nextReviewDay,
          );
          await repository.updateSession(sessionId, {
            currentPosition: questionIds.indexOf(questionId),
            lastActivityAt: deps.now(),
          });
        } else {
          // A concurrent request (double submit) recorded this answer first: reuse it
          // and do not count the attempt twice in the subject progress.
          attempt = await repository.getAttempt(sessionId, questionId);
          if (!attempt) return null;
        }
      }

      const attempts = await repository.listAttempts(userId);
      const answeredCount = attempts.filter(
        (candidate) => candidate.sessionId === sessionId,
      ).length;
      const finished = answeredCount >= session.totalQuestions;
      if (finished && session.status !== 'finished') {
        const now = deps.now();
        await repository.updateSession(sessionId, {
          status: 'finished',
          elapsedSeconds: sessionElapsedSeconds(session, now),
          lastResumedAt: null,
          lastActivityAt: now,
          finishedAt: now,
        });
      }
      return {
        correct: attempt.correct,
        correctAlternative: question.correctAlternative,
        comment: question.comment,
        nextReviewDay: attempt.nextReviewDay ?? nextReviewDayFor(logicalDay, null, weight),
        answeredCount,
        totalQuestions: session.totalQuestions,
        finished,
      };
    },

    async registerMetacognition(userId, sessionId, questionId, metacognition) {
      const stored = await repository.getSession(sessionId);
      if (!stored || stored.userId !== userId) return null;
      const attempt = await repository.getAttempt(sessionId, questionId);
      if (!attempt || attempt.userId !== userId) return null;
      if (!metacognitionMatchesResult(metacognition, attempt.correct)) return null;
      const session = await activateSession(stored);
      const context = await subjectContext();
      const weight = context.weights.get(attempt.subjectId) ?? 3;
      const nextReviewDay = nextReviewDayFor(attempt.logicalDay, metacognition, weight);
      await repository.setAttemptMetacognition(attempt.id, metacognition, nextReviewDay);
      await subjectProgress.setNextReviewDay(userId, attempt.subjectId, nextReviewDay);
      const [questionIds, attempts] = await Promise.all([
        repository.getSessionQuestionIds(sessionId),
        repository.listAttempts(userId),
      ]);
      const answeredIds = new Set(
        attempts
          .filter((candidate) => candidate.sessionId === sessionId)
          .map((candidate) => candidate.questionId),
      );
      const nextPosition = questionIds.findIndex((questionId) => !answeredIds.has(questionId));
      await repository.updateSession(sessionId, {
        currentPosition: nextPosition === -1 ? session.totalQuestions : nextPosition,
        lastActivityAt: deps.now(),
      });
      return { nextReviewDay };
    },

    async getStatistics(userId) {
      const [attempts, questions, context] = await Promise.all([
        repository.listAttempts(userId),
        repository.listQuestions(),
        subjectContext(),
      ]);
      const questionById = new Map(questions.map((question) => [question.id, question]));
      const bySubject = new Map<string, StatisticsBucket>();
      const byInstitution = new Map<string, StatisticsBucket>();
      const addTo = (
        buckets: Map<string, StatisticsBucket>,
        key: string,
        label: string,
        correct: boolean,
      ) => {
        const bucket = buckets.get(key) ?? { key, label, attempted: 0, correct: 0, accuracy: 0 };
        bucket.attempted += 1;
        if (correct) bucket.correct += 1;
        bucket.accuracy = bucket.attempted > 0 ? bucket.correct / bucket.attempted : 0;
        buckets.set(key, bucket);
      };
      for (const attempt of attempts) {
        addTo(
          bySubject,
          attempt.subjectId,
          context.labels.get(attempt.subjectId) ?? attempt.subjectId,
          attempt.correct,
        );
        const question = questionById.get(attempt.questionId);
        const institution = question?.institution ?? 'Desconhecida';
        addTo(byInstitution, institution, institution, attempt.correct);
      }
      const sortBuckets = (buckets: Map<string, StatisticsBucket>) =>
        [...buckets.values()].sort((a, b) => b.attempted - a.attempted);
      return {
        totalAttempted: attempts.length,
        totalCorrect: attempts.filter((attempt) => attempt.correct).length,
        bySubject: sortBuckets(bySubject),
        byInstitution: sortBuckets(byInstitution),
      };
    },
  };
}
