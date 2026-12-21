import { BLOCK_SIZE } from '@/engine/compose-plan';
import type { SubjectQuestionCounts } from '@/engine/area-question-progress';
import {
  composeGuidedDaySelection,
  latestAttemptByQuestion,
  normalizeMetacognition,
  orderSessionQuestionIds,
  selectManualQuestionIds,
  subjectQuestionAvailability,
  type GuidedDayAllocation,
  type Metacognition,
  type QuestionOrderMode,
  type QuestionSelectionMode,
  type StoredMetacognition,
  type SubjectQuestionAvailability,
} from '@/engine/question-selection';
import {
  PROVISIONAL_REVIEW_INTERVAL_CONFIG,
  reviewIntervalDays,
} from '@/engine/review-intervals';
import type { SubjectSnapshot } from '@/engine/types';
import { addDays } from '@/shared/logical-clock';

import type { AccountService } from '@/modules/account/account.service';
import type { CatalogService } from '@/modules/catalog/catalog.service';
import type { DayPlanService } from '@/modules/day-plan/day-plan.service';
import type { StreakService } from '@/modules/streak/streak.service';
import type { SubjectProgressService } from '@/modules/subject-progress/subject-progress.service';

import { EXAMPLE_QUESTIONS } from './example-questions';
import type {
  QuestionAnswerKey,
  QuestionAttemptRow,
  QuestionBankRepository,
  QuestionCommentary,
  QuestionHighlightColor,
  QuestionHighlightField,
  QuestionHighlightRow,
  QuestionNoteRow,
  QuestionRow,
  QuestionSessionKind,
  QuestionSessionPatch,
  QuestionSessionRow,
  QuestionSessionStatus,
  QuestionStatus,
} from './question-bank.repository';

export { PROVISIONAL_REVIEW_INTERVAL_CONFIG };
export type { QuestionOrderMode };
export const MAX_SESSION_NAME_LENGTH = 80;
export const DEFAULT_SESSION_NAME = 'Sessão de questões';
export const SESSION_INACTIVITY_PAUSE_MINUTES = 60;
export const MAX_QUESTION_DURATION_SECONDS = 7200;
export const MAX_NOTE_BODY_LENGTH = 5000;

/** Thrown by createSession when no question matches the requested filters. */
export class NoQuestionsMatchError extends Error {
  constructor() {
    super('no_questions_match');
    this.name = 'NoQuestionsMatchError';
  }
}

export interface SessionFiltersInput {
  subjectIds: string[];
  name?: string | null;
  order?: QuestionOrderMode;
  process?: string | null;
  institution?: string | null;
  year?: number | null;
  includeAnnulled: boolean;
  includeOutdated: boolean;
  includeProblematic: boolean;
  excludePreliminary?: boolean;
  quantity: number;
  mode?: QuestionSelectionMode;
}

export interface QuestionAvailabilityFiltersInput {
  process?: string | null;
  institution?: string | null;
  year?: number | null;
  includeAnnulled?: boolean;
  includeOutdated?: boolean;
  includeProblematic?: boolean;
  excludePreliminary?: boolean;
}

export type PublicQuestionCommentary = Omit<QuestionCommentary, 'reviewStatus' | 'updateNotes'>;

export function toPublicCommentary(
  commentary: QuestionCommentary | null | undefined,
): PublicQuestionCommentary | null {
  if (!commentary) return null;
  return {
    mainTheme: commentary.mainTheme,
    subtheme: commentary.subtheme,
    specialty: commentary.specialty,
    correctExplanation: commentary.correctExplanation,
    alternativeExplanations: commentary.alternativeExplanations,
    keyPoints: commentary.keyPoints,
    keyConcept: commentary.keyConcept,
    references: commentary.references,
    examUrl: commentary.examUrl,
    answerKeyUrl: commentary.answerKeyUrl,
  };
}

export interface QuestionView {
  id: string;
  subjectId: string;
  subjectName: string;
  subjectPath: string;
  statement: string;
  alternatives: string[];
  process: string | null;
  institution: string | null;
  board: string | null;
  year: number | null;
  examType: 'R1' | 'R+';
  status: QuestionStatus;
  source: 'example' | 'imported';
  answered: boolean;
  chosenAlternative: number | null;
  correct: boolean | null;
  correctAlternative: number | null;
  acceptedAlternatives: number[] | null;
  answerKey: QuestionAnswerKey;
  comment: string | null;
  commentary: PublicQuestionCommentary | null;
  metacognition: Metacognition | null;
  nextReviewDay: string | null;
  notes: QuestionNoteView[];
  highlights: QuestionHighlightView[];
}

export interface QuestionNoteView {
  id: string;
  questionId: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionHighlightView {
  id: string;
  questionId: string;
  field: QuestionHighlightField;
  alternativeIndex: number | null;
  startOffset: number;
  endOffset: number;
  color: QuestionHighlightColor;
  createdAt: string;
}

export interface AnnotatedQuestionView {
  id: string;
  subjectId: string;
  subjectName: string;
  subjectPath: string;
  statement: string;
  alternatives: string[];
  correctAlternative: number | null;
  process: string | null;
  institution: string | null;
  board: string | null;
  year: number | null;
  examType: 'R1' | 'R+';
  status: QuestionStatus;
  source: 'example' | 'imported';
  answered: boolean;
  acceptedAlternatives: number[];
  answerKey: QuestionAnswerKey;
  comment: string | null;
  commentary: PublicQuestionCommentary | null;
  notes: QuestionNoteView[];
  highlights: QuestionHighlightView[];
  lastNoteUpdatedAt: string;
}

export interface CreateHighlightInput {
  questionId: string;
  field: QuestionHighlightField;
  alternativeIndex: number | null;
  startOffset: number;
  endOffset: number;
  color: QuestionHighlightColor;
}

export interface GuidedDaySubjectView {
  subjectId: string;
  subjectName: string;
  kind: 'new' | 'review';
  requestedQuestions: number;
  targetQuestions: number;
  selectedQuestions: number;
  missing: boolean;
  shortageQuestions: number;
}

export interface GuidedDayView {
  logicalDay: string;
  planId: string;
  allocations: GuidedDaySubjectView[];
  missingSubjects: GuidedDaySubjectView[];
  shortageSubjects: GuidedDaySubjectView[];
  newQuestions: number;
  reviewQuestions: number;
  targetQuestions: number;
  tomorrowSubjects: { subjectId: string; subjectName: string; questions: number }[];
}

export interface GuidedDayResult {
  logicalDay: string;
  session: SessionView | null;
  guided: GuidedDayView | null;
  created: boolean;
}

export interface SessionView {
  id: string;
  name: string | null;
  kind: QuestionSessionKind;
  logicalDay: string | null;
  guided: GuidedDayView | null;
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
  name: string | null;
  kind: QuestionSessionKind;
  logicalDay: string | null;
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
  correctAlternative: number | null;
  acceptedAlternatives: number[];
  answerKey: QuestionAnswerKey;
  comment: string | null;
  commentary: PublicQuestionCommentary | null;
  nextReviewDay: string;
  answeredCount: number;
  totalQuestions: number;
  finished: boolean;
}

export interface QuestionBankFilters {
  processes: string[];
  years: number[];
  totalQuestions: number;
  exampleQuestions: number;
  availableQuestions: number;
  newQuestions: number;
  reviewQuestions: number;
  dueReviewQuestions: number;
  subjectAvailability: SubjectQuestionAvailability[];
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
  byProcess: StatisticsBucket[];
}

export interface QuestionBankServiceDeps {
  repository: QuestionBankRepository;
  catalog: CatalogService;
  subjectProgress: SubjectProgressService;
  account: AccountService;
  dayPlan: Pick<DayPlanService, 'openDay' | 'getItemsForDay' | 'setItemStatus'>;
  streak: Pick<StreakService, 'recordActivity'>;
  now: () => Date;
  logicalDayFor: (userId: string) => Promise<string>;
}

export interface QuestionBankService {
  getFilters(
    userId?: string | null,
    input?: QuestionAvailabilityFiltersInput,
  ): Promise<QuestionBankFilters>;
  createSession(userId: string, input: SessionFiltersInput): Promise<SessionView>;
  getGuidedDay(userId: string): Promise<GuidedDayResult>;
  startGuidedDay(userId: string): Promise<GuidedDayResult>;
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
    metacognition: StoredMetacognition,
  ): Promise<{ nextReviewDay: string } | null>;
  getStatistics(userId: string): Promise<QuestionBankStatistics>;
  listSubjectQuestionCounts(userId: string): Promise<SubjectQuestionCounts[]>;
  createNote(userId: string, questionId: string, body: string): Promise<QuestionNoteView | null>;
  listNotesForQuestion(userId: string, questionId: string): Promise<QuestionNoteView[]>;
  updateNote(userId: string, noteId: string, body: string): Promise<QuestionNoteView | null>;
  deleteNote(userId: string, noteId: string): Promise<boolean>;
  listAnnotatedQuestions(
    userId: string,
    search?: string | null,
  ): Promise<AnnotatedQuestionView[]>;
  createHighlight(
    userId: string,
    input: CreateHighlightInput,
  ): Promise<QuestionHighlightView | null>;
  listHighlights(
    userId: string,
    questionId?: string | null,
  ): Promise<QuestionHighlightView[]>;
  deleteHighlight(userId: string, highlightId: string): Promise<boolean>;
}

type AnswerKeyFields = Pick<QuestionRow, 'correctAlternative' | 'acceptedAlternatives' | 'status'>;

export function acceptedAlternativesOf(question: AnswerKeyFields): number[] {
  if (question.status === 'annulled') return [];
  const accepted = question.acceptedAlternatives ?? [];
  return accepted.includes(question.correctAlternative)
    ? [...accepted].sort((first, second) => first - second)
    : [question.correctAlternative, ...accepted].sort((first, second) => first - second);
}

export function isAcceptedAlternative(question: AnswerKeyFields, chosenAlternative: number): boolean {
  if (question.status === 'annulled') return true;
  return acceptedAlternativesOf(question).includes(chosenAlternative);
}

export function countsForProgress(question: Pick<QuestionRow, 'status'>): boolean {
  return question.status !== 'annulled';
}

export function publicCorrectAlternative(question: AnswerKeyFields): number | null {
  return question.status === 'annulled' ? null : question.correctAlternative;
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
    if (input.excludePreliminary && question.answerKey === 'preliminary') return false;
    if (leafSubjectIds !== null && !leafSubjectIds.has(question.subjectId)) return false;
    const process = input.process ?? input.institution;
    if (process && question.process !== process) return false;
    if (input.year !== null && input.year !== undefined && question.year !== input.year) {
      return false;
    }
    return true;
  });
}

export function nextReviewDayFor(
  logicalDay: string,
  metacognition: StoredMetacognition | null,
  weight: SubjectSnapshot['weight'],
  consecutiveCorrectAnswers = 1,
): string {
  return addDays(
    logicalDay,
    reviewIntervalDays({
      metacognition: normalizeMetacognition(metacognition),
      subjectWeight: weight,
      consecutiveCorrectAnswers,
    }),
  );
}

export function metacognitionMatchesResult(
  metacognition: StoredMetacognition,
  correct: boolean,
): boolean {
  const normalized = normalizeMetacognition(metacognition);
  return correct
    ? normalized === 'correct' || normalized === 'guessed'
    : normalized === 'wrong' || normalized === 'guessed';
}

export { normalizeMetacognition };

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

export function normalizeNoteBody(body: string): string | null {
  const trimmed = body.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_NOTE_BODY_LENGTH) return null;
  return trimmed;
}

export function normalizeSessionName(name: string | null | undefined): string | null {
  const trimmed = (name ?? '').trim().replace(/\s+/g, ' ');
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, MAX_SESSION_NAME_LENGTH);
}

export function highlightRangeIsValid(
  question: Pick<QuestionRow, 'statement' | 'alternatives'>,
  input: CreateHighlightInput,
): boolean {
  if (!Number.isInteger(input.startOffset) || !Number.isInteger(input.endOffset)) return false;
  let text: string;
  if (input.field === 'statement') {
    if (input.alternativeIndex !== null) return false;
    text = question.statement;
  } else {
    if (
      input.alternativeIndex === null ||
      !Number.isInteger(input.alternativeIndex) ||
      input.alternativeIndex < 0 ||
      input.alternativeIndex >= question.alternatives.length
    ) {
      return false;
    }
    text = question.alternatives[input.alternativeIndex];
  }
  return input.startOffset >= 0 && input.endOffset > input.startOffset && input.endOffset <= text.length;
}

function normalizeSearchTerm(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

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
      process: null,
      institution: null,
      board: null,
      year: null,
      examType: 'R1',
      status: 'valid',
      comment: question.comment,
      acceptedAlternatives: null,
      answerKey: 'final',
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

  function toNoteView(note: QuestionNoteRow): QuestionNoteView {
    return {
      id: note.id,
      questionId: note.questionId,
      body: note.body,
      createdAt: note.createdAt.toISOString(),
      updatedAt: note.updatedAt.toISOString(),
    };
  }

  function toHighlightView(highlight: QuestionHighlightRow): QuestionHighlightView {
    return {
      id: highlight.id,
      questionId: highlight.questionId,
      field: highlight.field,
      alternativeIndex: highlight.alternativeIndex,
      startOffset: highlight.startOffset,
      endOffset: highlight.endOffset,
      color: highlight.color,
      createdAt: highlight.createdAt.toISOString(),
    };
  }

  function toQuestionView(
    question: QuestionRow,
    context: Awaited<ReturnType<typeof subjectContext>>,
    attempt: {
      chosenAlternative: number;
      correct: boolean;
      metacognition: StoredMetacognition | null;
      nextReviewDay: string | null;
    } | null,
    notes: QuestionNoteRow[] = [],
    highlights: QuestionHighlightRow[] = [],
    commentary: QuestionCommentary | null = null,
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
      process: question.process,
      institution: question.institution,
      board: question.board,
      year: question.year,
      examType: question.examType,
      status: question.status,
      source: question.source,
      answered: attempt !== null,
      chosenAlternative: attempt?.chosenAlternative ?? null,
      correct: attempt?.correct ?? null,
      correctAlternative: attempt === null ? null : publicCorrectAlternative(question),
      acceptedAlternatives: attempt === null ? null : acceptedAlternativesOf(question),
      answerKey: question.answerKey,
      comment: attempt === null ? null : question.comment,
      commentary: attempt === null ? null : toPublicCommentary(commentary),
      metacognition: normalizeMetacognition(attempt?.metacognition ?? null),
      nextReviewDay: attempt?.nextReviewDay ?? null,
      notes: notes.map(toNoteView),
      highlights: highlights.map(toHighlightView),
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

  function attemptHistory(attempts: QuestionAttemptRow[], questions: QuestionRow[] = []) {
    const annulledIds = new Set(
      questions.filter((question) => !countsForProgress(question)).map((question) => question.id),
    );
    return attempts
      .filter((attempt) => !annulledIds.has(attempt.questionId))
      .map((attempt) => ({
        questionId: attempt.questionId,
        correct: attempt.correct,
        metacognition: attempt.metacognition,
        logicalDay: attempt.logicalDay,
        nextReviewDay: attempt.nextReviewDay,
        createdAt: attempt.createdAt.toISOString(),
      }));
  }

  function guidedSubjectView(allocation: GuidedDayAllocation): GuidedDaySubjectView {
    return {
      subjectId: allocation.subjectId,
      subjectName: allocation.subjectName,
      kind: allocation.kind,
      requestedQuestions: allocation.requestedQuestions,
      targetQuestions: allocation.targetQuestions,
      selectedQuestions: allocation.selectedQuestions,
      missing: allocation.missing,
      shortageQuestions: allocation.shortageQuestions,
    };
  }

  function guidedViewFromSession(
    session: QuestionSessionRow,
    attempts: QuestionAttemptRow[],
    context: Awaited<ReturnType<typeof subjectContext>>,
  ): GuidedDayView | null {
    if (session.kind !== 'guided_day' || session.logicalDay === null) return null;
    const stored = session.filters.guided;
    if (!stored || typeof stored !== 'object') return null;
    const guided = stored as Partial<GuidedDayView>;
    if (!Array.isArray(guided.allocations)) return null;
    const allocations = guided.allocations.filter(
      (allocation): allocation is GuidedDaySubjectView =>
        !!allocation &&
        typeof allocation === 'object' &&
        typeof allocation.subjectId === 'string' &&
        typeof allocation.subjectName === 'string' &&
        (allocation.kind === 'new' || allocation.kind === 'review'),
    );
    const tomorrow = addDays(session.logicalDay, 1);
    const latestByQuestion = latestAttemptByQuestion(attemptHistory(attempts));
    const questionSubjectById = new Map(
      attempts.map((attempt) => [attempt.questionId, attempt.subjectId]),
    );
    const tomorrowCounts = new Map<string, number>();
    for (const attempt of latestByQuestion.values()) {
      if (attempt.nextReviewDay !== tomorrow) continue;
      const subjectId = questionSubjectById.get(attempt.questionId);
      if (!subjectId) continue;
      tomorrowCounts.set(subjectId, (tomorrowCounts.get(subjectId) ?? 0) + 1);
    }
    return {
      logicalDay: session.logicalDay,
      planId: typeof guided.planId === 'string' ? guided.planId : session.dayPlanId ?? '',
      allocations,
      missingSubjects: allocations.filter((allocation) => allocation.missing),
      shortageSubjects: allocations.filter(
        (allocation) => allocation.shortageQuestions > 0,
      ),
      newQuestions:
        typeof guided.newQuestions === 'number'
          ? guided.newQuestions
          : allocations
              .filter((allocation) => allocation.kind === 'new')
              .reduce((sum, allocation) => sum + allocation.selectedQuestions, 0),
      reviewQuestions:
        typeof guided.reviewQuestions === 'number'
          ? guided.reviewQuestions
          : allocations
              .filter((allocation) => allocation.kind === 'review')
              .reduce((sum, allocation) => sum + allocation.selectedQuestions, 0),
      targetQuestions:
        typeof guided.targetQuestions === 'number'
          ? guided.targetQuestions
          : allocations.reduce((sum, allocation) => sum + allocation.targetQuestions, 0),
      tomorrowSubjects: [...tomorrowCounts.entries()]
        .map(([subjectId, questions]) => ({
          subjectId,
          subjectName: context.labels.get(subjectId) ?? subjectId,
          questions,
        }))
        .sort((left, right) => left.subjectName.localeCompare(right.subjectName, 'pt-BR')),
    };
  }

  async function existingGuidedSession(
    userId: string,
    logicalDay: string,
  ): Promise<QuestionSessionRow | null> {
    const sessions = await repository.listSessionsByUser(userId);
    return (
      sessions.find(
        (session) => session.kind === 'guided_day' && session.logicalDay === logicalDay,
      ) ?? null
    );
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
    const [questionIds, allQuestions, attempts, context, notes, highlights] =
      await Promise.all([
        repository.getSessionQuestionIds(sessionId),
        repository.listQuestions(),
        repository.listAttempts(userId),
        subjectContext(),
        repository.listNotes(userId),
        repository.listHighlights(userId),
      ]);
    const questionById = new Map(allQuestions.map((question) => [question.id, question]));
    const sessionAttempts = attempts.filter((attempt) => attempt.sessionId === sessionId);
    const attemptByQuestion = new Map(
      sessionAttempts.map((attempt) => [attempt.questionId, attempt]),
    );
    const commentaries = await repository.listCommentaries(
      questionIds.filter((questionId) => {
        const attempt = attemptByQuestion.get(questionId);
        return attempt !== undefined && attempt.metacognition === null;
      }),
    );
    const questions = questionIds
      .map((questionId) => questionById.get(questionId))
      .filter((question): question is QuestionRow => question !== undefined)
      .map((question) =>
        toQuestionView(
          question,
          context,
          attemptByQuestion.get(question.id) ?? null,
          notes.filter((note) => note.questionId === question.id),
          highlights.filter((highlight) => highlight.questionId === question.id),
          commentaries.get(question.id) ?? null,
        ),
      );
    const elapsedSeconds = sessionElapsedSeconds(session, deps.now());
    return {
      id: session.id,
      name: session.name,
      kind: session.kind,
      logicalDay: session.logicalDay,
      guided: guidedViewFromSession(session, attempts, context),
      status: session.status,
      totalQuestions: session.totalQuestions,
      answeredCount: questions.filter((question) => question.answered).length,
      correctCount: questions.filter(
        (question) => question.correct === true && question.status !== 'annulled',
      ).length,
      currentPosition: clampPosition(session.currentPosition, session.totalQuestions),
      elapsedSeconds,
      averageSecondsPerQuestion: averageSecondsPerQuestion(sessionAttempts, elapsedSeconds),
      lastActivityAt: session.lastActivityAt.toISOString(),
      questions,
    };
  }

  return {
    async getFilters(userId, input = {}) {
      const questions = await ensureExampleQuestions();
      const eligible = selectQuestions(
        questions,
        {
          subjectIds: [],
          process: input.process ?? input.institution ?? null,
          year: input.year ?? null,
          includeAnnulled: input.includeAnnulled ?? false,
          includeOutdated: input.includeOutdated ?? false,
          includeProblematic: input.includeProblematic ?? false,
          excludePreliminary: input.excludePreliminary ?? false,
          quantity: 0,
        },
        null,
      );
      const attempts = userId ? await repository.listAttempts(userId) : [];
      const logicalDay = userId
        ? await deps.logicalDayFor(userId)
        : deps.now().toISOString().slice(0, 10);
      const availability = subjectQuestionAvailability(
        eligible,
        attemptHistory(attempts, questions),
        logicalDay,
      );
      const totals = availability.reduce(
        (sum, subject) => ({
          availableQuestions: sum.availableQuestions + subject.totalQuestions,
          newQuestions: sum.newQuestions + subject.newQuestions,
          reviewQuestions: sum.reviewQuestions + subject.reviewQuestions,
          dueReviewQuestions: sum.dueReviewQuestions + subject.dueReviewQuestions,
        }),
        {
          availableQuestions: 0,
          newQuestions: 0,
          reviewQuestions: 0,
          dueReviewQuestions: 0,
        },
      );
      return {
        processes: [
          ...new Set(
            questions
              .map((question) => question.process)
              .filter((process): process is string => process !== null),
          ),
        ].sort((a, b) => a.localeCompare(b, 'pt-BR')),
        years: [
          ...new Set(
            questions
              .map((question) => question.year)
              .filter((year): year is number => year !== null),
          ),
        ].sort((a, b) => b - a),
        totalQuestions: questions.length,
        exampleQuestions: questions.filter((question) => question.source === 'example').length,
        ...totals,
        subjectAvailability: availability,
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
      const mode = input.mode ?? 'new_and_review';
      const eligible = shuffled(selectQuestions(questions, input, leafSubjectIds));
      const attempts = await repository.listAttempts(userId);
      const logicalDay = await deps.logicalDayFor(userId);
      const order = input.order ?? 'random';
      const selectedIds = selectManualQuestionIds({
        candidates: eligible,
        attempts: attemptHistory(attempts, questions),
        mode,
        quantity,
        logicalDay,
      });
      const subjectIdByQuestionId = new Map(
        eligible.map((question) => [question.id, question.subjectId]),
      );
      const selectedQuestionIds = orderSessionQuestionIds({
        questionIds: selectedIds,
        subjectIdByQuestionId,
        subjectOrder: input.subjectIds,
        order,
      });
      const name = normalizeSessionName(input.name);
      // Never persist an empty session: it would sit forever in "Questões em andamento".
      if (selectedQuestionIds.length === 0) throw new NoQuestionsMatchError();
      const session = await repository.createSession(
        userId,
        { ...input, mode, order, name },
        selectedQuestionIds,
        deps.now(),
        { kind: 'manual', name },
      );
      const view = await sessionView(userId, session.id);
      return view!;
    },

    async getGuidedDay(userId) {
      const logicalDay = await deps.logicalDayFor(userId);
      const existing = await existingGuidedSession(userId, logicalDay);
      if (!existing) {
        return { logicalDay, session: null, guided: null, created: false };
      }
      const session = await sessionView(userId, existing.id);
      return {
        logicalDay,
        session,
        guided: session?.guided ?? null,
        created: false,
      };
    },

    async startGuidedDay(userId) {
      const logicalDay = await deps.logicalDayFor(userId);
      const existing = await existingGuidedSession(userId, logicalDay);
      if (existing) {
        const session = await sessionView(userId, existing.id);
        return {
          logicalDay,
          session,
          guided: session?.guided ?? null,
          created: false,
        };
      }

      const [plan, preferences, questions, attempts] = await Promise.all([
        deps.dayPlan.openDay(userId, logicalDay),
        deps.account.getEffectivePreferences(userId),
        ensureExampleQuestions(),
        repository.listAttempts(userId),
      ]);
      const pendingSubjects = plan.items
        .filter((item) => item.status === 'pending')
        .map((item) => ({
          subjectId: item.subjectId,
          subjectName: item.subjectName,
          kind: item.kind,
          requestedQuestions: item.blocks * BLOCK_SIZE,
        }));
      const selection = composeGuidedDaySelection({
        logicalDay,
        dailyGoal: preferences.dailyGoal,
        subjects: pendingSubjects,
        candidates: questions,
        attempts: attemptHistory(attempts, questions),
      });
      const allocations = selection.allocations.map(guidedSubjectView);
      const guided: GuidedDayView = {
        logicalDay,
        planId: plan.planId,
        allocations,
        missingSubjects: allocations.filter((allocation) => allocation.missing),
        shortageSubjects: allocations.filter(
          (allocation) => allocation.shortageQuestions > 0,
        ),
        newQuestions: selection.newQuestions,
        reviewQuestions: selection.reviewQuestions,
        targetQuestions: selection.targetQuestions,
        tomorrowSubjects: [],
      };
      if (selection.questionIds.length === 0) {
        return { logicalDay, session: null, guided, created: false };
      }

      let createdSession: QuestionSessionRow;
      try {
        createdSession = await repository.createSession(
          userId,
          { mode: 'guided_day', guided },
          selection.questionIds,
          deps.now(),
          {
            kind: 'guided_day',
            logicalDay,
            dayPlanId: plan.planId,
          },
        );
      } catch {
        const concurrent = await existingGuidedSession(userId, logicalDay);
        if (!concurrent) throw new Error('Não foi possível criar a sessão do dia.');
        const session = await sessionView(userId, concurrent.id);
        return {
          logicalDay,
          session,
          guided: session?.guided ?? guided,
          created: false,
        };
      }
      const session = await sessionView(userId, createdSession.id);
      return {
        logicalDay,
        session,
        guided: session?.guided ?? guided,
        created: true,
      };
    },

    getSession(userId, sessionId) {
      return sessionView(userId, sessionId);
    },

    async listOngoingSessions(userId) {
      const [storedSessions, attempts, annulledIds] = await Promise.all([
        repository.listSessionsByUser(userId),
        repository.listAttempts(userId),
        repository.listAnnulledQuestionIds(),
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
          name: session.name,
          kind: session.kind,
          logicalDay: session.logicalDay,
          status: session.status,
          totalQuestions: session.totalQuestions,
          answeredCount: sessionAttempts.length,
          correctCount: sessionAttempts.filter(
            (attempt) => attempt.correct && !annulledIds.has(attempt.questionId),
          ).length,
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
        const correct = isAcceptedAlternative(question, chosenAlternative);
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
          if (countsForProgress(question)) {
            await subjectProgress.applyQuestionAttempt(
              userId,
              question.subjectId,
              correct,
              logicalDay,
              nextReviewDay,
            );
          }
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
        correctAlternative: publicCorrectAlternative(question),
        acceptedAlternatives: acceptedAlternativesOf(question),
        answerKey: question.answerKey,
        comment: question.comment,
        commentary: toPublicCommentary(
          (await repository.listCommentaries([question.id])).get(question.id),
        ),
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
      const normalizedMetacognition = normalizeMetacognition(metacognition)!;
      const session = await activateSession(stored);
      const context = await subjectContext();
      const weight = context.weights.get(attempt.subjectId) ?? 3;
      const priorAttempts = (await repository.listAttempts(userId))
        .filter(
          (candidate) =>
            candidate.questionId === questionId && candidate.id !== attempt.id,
        )
        .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());
      let consecutiveCorrectAnswers = normalizedMetacognition === 'correct' ? 1 : 0;
      if (normalizedMetacognition === 'correct') {
        for (const priorAttempt of [...priorAttempts].reverse()) {
          if (normalizeMetacognition(priorAttempt.metacognition) !== 'correct') break;
          consecutiveCorrectAnswers += 1;
        }
      }
      const nextReviewDay = nextReviewDayFor(
        attempt.logicalDay,
        normalizedMetacognition,
        weight,
        consecutiveCorrectAnswers,
      );
      await repository.setAttemptMetacognition(
        attempt.id,
        normalizedMetacognition,
        nextReviewDay,
      );
      const answeredQuestion = await repository.getQuestion(questionId);
      if (!answeredQuestion || countsForProgress(answeredQuestion)) {
        await subjectProgress.setNextReviewDay(userId, attempt.subjectId, nextReviewDay);
      }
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
      if (session.kind === 'guided_day' && session.logicalDay !== null) {
        const questions = await repository.listQuestions();
        const subjectByQuestionId = new Map(
          questions.map((question) => [question.id, question.subjectId]),
        );
        const sessionAttempts = attempts.filter(
          (candidate) => candidate.sessionId === sessionId,
        );
        const completedAttemptByQuestionId = new Map(
          sessionAttempts
            .filter((candidate) => candidate.metacognition !== null)
            .map((candidate) => [candidate.questionId, candidate]),
        );
        const subjectQuestionIds = questionIds.filter(
          (candidateId) => subjectByQuestionId.get(candidateId) === attempt.subjectId,
        );
        const subjectComplete =
          subjectQuestionIds.length > 0 &&
          subjectQuestionIds.every((candidateId) =>
            completedAttemptByQuestionId.has(candidateId),
          );
        if (subjectComplete) {
          const dayItems = await deps.dayPlan.getItemsForDay(userId, session.logicalDay);
          const pendingItem = dayItems?.items.find(
            (item) => item.subjectId === attempt.subjectId && item.status === 'pending',
          );
          if (pendingItem) {
            await deps.dayPlan.setItemStatus(pendingItem.id, 'done');
          }
          const refreshed = await deps.dayPlan.getItemsForDay(userId, session.logicalDay);
          const planComplete =
            !!refreshed &&
            refreshed.items.length > 0 &&
            refreshed.items.every((item) => item.status !== 'pending');
          await deps.streak.recordActivity(userId, session.logicalDay, planComplete);
        }
      }
      return { nextReviewDay };
    },

    async listSubjectQuestionCounts(userId) {
      return repository.listSubjectQuestionCounts(userId);
    },

    async getStatistics(userId) {
      const [attempts, questions, context] = await Promise.all([
        repository.listAttempts(userId),
        repository.listQuestions(),
        subjectContext(),
      ]);
      const questionById = new Map(questions.map((question) => [question.id, question]));
      const countedAttempts = attempts.filter((attempt) => {
        const question = questionById.get(attempt.questionId);
        return !question || countsForProgress(question);
      });
      const bySubject = new Map<string, StatisticsBucket>();
      const byProcess = new Map<string, StatisticsBucket>();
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
      for (const attempt of countedAttempts) {
        addTo(
          bySubject,
          attempt.subjectId,
          context.labels.get(attempt.subjectId) ?? attempt.subjectId,
          attempt.correct,
        );
        const question = questionById.get(attempt.questionId);
        const process = question?.process ?? 'Sem processo identificado';
        addTo(byProcess, process, process, attempt.correct);
      }
      const sortBuckets = (buckets: Map<string, StatisticsBucket>) =>
        [...buckets.values()].sort((a, b) => b.attempted - a.attempted);
      return {
        totalAttempted: countedAttempts.length,
        totalCorrect: countedAttempts.filter((attempt) => attempt.correct).length,
        bySubject: sortBuckets(bySubject),
        byProcess: sortBuckets(byProcess),
      };
    },

    async createNote(userId, questionId, body) {
      const normalized = normalizeNoteBody(body);
      if (normalized === null) return null;
      const questions = await repository.listQuestions();
      if (!questions.some((question) => question.id === questionId)) return null;
      const now = deps.now();
      const note = await repository.insertNote({
        userId,
        questionId,
        body: normalized,
        createdAt: now,
        updatedAt: now,
      });
      return toNoteView(note);
    },

    async listNotesForQuestion(userId, questionId) {
      const notes = await repository.listNotes(userId);
      return notes.filter((note) => note.questionId === questionId).map(toNoteView);
    },

    async updateNote(userId, noteId, body) {
      const normalized = normalizeNoteBody(body);
      if (normalized === null) return null;
      const note = await repository.updateNote(userId, noteId, normalized, deps.now());
      return note ? toNoteView(note) : null;
    },

    deleteNote(userId, noteId) {
      return repository.deleteNote(userId, noteId);
    },

    async listAnnotatedQuestions(userId, search) {
      const [notes, highlights, questions, context, attempts] = await Promise.all([
        repository.listNotes(userId),
        repository.listHighlights(userId),
        repository.listQuestions(),
        subjectContext(),
        repository.listAttempts(userId),
      ]);
      const answeredIds = new Set(attempts.map((attempt) => attempt.questionId));
      const questionById = new Map(questions.map((question) => [question.id, question]));
      const notesByQuestion = new Map<string, QuestionNoteRow[]>();
      for (const note of notes) {
        const group = notesByQuestion.get(note.questionId) ?? [];
        group.push(note);
        notesByQuestion.set(note.questionId, group);
      }
      const term = search ? normalizeSearchTerm(search) : '';
      const commentaries = await repository.listCommentaries(
        [...notesByQuestion.keys()].filter((questionId) => answeredIds.has(questionId)),
      );
      const annotated: AnnotatedQuestionView[] = [];
      for (const [questionId, questionNotes] of notesByQuestion) {
        const question = questionById.get(questionId);
        if (!question) continue;
        const ancestorIds = context.ancestors.get(question.subjectId) ?? [];
        const subjectPath = [...ancestorIds]
          .reverse()
          .map((id) => context.labels.get(id) ?? id)
          .join(' › ');
        const subjectName = context.labels.get(question.subjectId) ?? question.subjectId;
        if (term) {
          const haystack = normalizeSearchTerm(
            [
              ...questionNotes.map((note) => note.body),
              subjectName,
              subjectPath,
              question.process ?? '',
              question.institution ?? '',
              question.board ?? '',
              question.statement,
            ].join(' '),
          );
          if (!haystack.includes(term)) continue;
        }
        const sortedNotes = [...questionNotes].sort(
          (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
        );
        const answered = answeredIds.has(question.id);
        annotated.push({
          id: question.id,
          subjectId: question.subjectId,
          subjectName,
          subjectPath,
          statement: question.statement,
          alternatives: question.alternatives,
          correctAlternative: answered ? publicCorrectAlternative(question) : null,
          process: question.process,
          institution: question.institution,
          board: question.board,
          year: question.year,
          examType: question.examType,
          status: question.status,
          source: question.source,
          answered,
          acceptedAlternatives: answered ? acceptedAlternativesOf(question) : [],
          answerKey: question.answerKey,
          comment: answered ? question.comment : null,
          commentary: answered ? toPublicCommentary(commentaries.get(question.id)) : null,
          notes: sortedNotes.map(toNoteView),
          highlights: highlights
            .filter((highlight) => highlight.questionId === question.id)
            .map(toHighlightView),
          lastNoteUpdatedAt: sortedNotes[0].updatedAt.toISOString(),
        });
      }
      return annotated.sort((a, b) => b.lastNoteUpdatedAt.localeCompare(a.lastNoteUpdatedAt));
    },

    async createHighlight(userId, input) {
      const questions = await repository.listQuestions();
      const question = questions.find((candidate) => candidate.id === input.questionId);
      if (!question || !highlightRangeIsValid(question, input)) return null;
      const highlight = await repository.insertHighlight({
        userId,
        questionId: input.questionId,
        field: input.field,
        alternativeIndex: input.alternativeIndex,
        startOffset: input.startOffset,
        endOffset: input.endOffset,
        color: input.color,
        createdAt: deps.now(),
      });
      return toHighlightView(highlight);
    },

    async listHighlights(userId, questionId) {
      const highlights = await repository.listHighlights(userId);
      return highlights
        .filter((highlight) => !questionId || highlight.questionId === questionId)
        .map(toHighlightView);
    },

    deleteHighlight(userId, highlightId) {
      return repository.deleteHighlight(userId, highlightId);
    },

  };
}
