import { TARGET_INTERVALS } from '@/engine/calculate-priority';
import type { SubjectSnapshot } from '@/engine/types';
import { addDays } from '@/shared/logical-clock';

import type { AccountService } from '@/modules/account/account.service';
import type { CatalogService } from '@/modules/catalog/catalog.service';
import type { SubjectProgressService } from '@/modules/subject-progress/subject-progress.service';

import { EXAMPLE_QUESTIONS } from './example-questions';
import type {
  Metacognition,
  QuestionBankRepository,
  QuestionRow,
  QuestionStatus,
} from './question-bank.repository';

export const NOT_CONFIDENT_REVIEW_DAYS = 7;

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
}

export interface SessionView {
  id: string;
  status: 'in_progress' | 'finished';
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  questions: QuestionView[];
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
  answerQuestion(
    userId: string,
    sessionId: string,
    questionId: string,
    chosenAlternative: number,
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
    };
  }

  async function sessionView(userId: string, sessionId: string): Promise<SessionView | null> {
    const session = await repository.getSession(sessionId);
    if (!session || session.userId !== userId) return null;
    const [questionIds, allQuestions, attempts, context] = await Promise.all([
      repository.getSessionQuestionIds(sessionId),
      repository.listQuestions(),
      repository.listAttempts(userId),
      subjectContext(),
    ]);
    const questionById = new Map(allQuestions.map((question) => [question.id, question]));
    const attemptByQuestion = new Map(
      attempts
        .filter((attempt) => attempt.sessionId === sessionId)
        .map((attempt) => [attempt.questionId, attempt]),
    );
    const questions = questionIds
      .map((questionId) => questionById.get(questionId))
      .filter((question): question is QuestionRow => question !== undefined)
      .map((question) => toQuestionView(question, context, attemptByQuestion.get(question.id) ?? null));
    return {
      id: session.id,
      status: session.status,
      totalQuestions: session.totalQuestions,
      answeredCount: questions.filter((question) => question.answered).length,
      correctCount: questions.filter((question) => question.correct === true).length,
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
      const session = await repository.createSession(
        userId,
        { ...input },
        selected.map((question) => question.id),
      );
      const view = await sessionView(userId, session.id);
      return view!;
    },

    getSession(userId, sessionId) {
      return sessionView(userId, sessionId);
    },

    async answerQuestion(userId, sessionId, questionId, chosenAlternative) {
      const session = await repository.getSession(sessionId);
      if (!session || session.userId !== userId) return null;
      const questionIds = await repository.getSessionQuestionIds(sessionId);
      if (!questionIds.includes(questionId)) return null;
      const questions = await repository.listQuestions();
      const question = questions.find((candidate) => candidate.id === questionId);
      if (!question) return null;

      const existing = await repository.getAttempt(sessionId, questionId);
      const logicalDay = await deps.logicalDayFor(userId);
      const context = await subjectContext();
      const weight = context.weights.get(question.subjectId) ?? 3;

      let attempt = existing;
      if (!attempt) {
        const correct = chosenAlternative === question.correctAlternative;
        const nextReviewDay = nextReviewDayFor(logicalDay, null, weight);
        attempt = await repository.insertAttempt({
          userId,
          sessionId,
          questionId,
          subjectId: question.subjectId,
          chosenAlternative,
          correct,
          metacognition: null,
          logicalDay,
          nextReviewDay,
        });
        await subjectProgress.applyQuestionAttempt(
          userId,
          question.subjectId,
          correct,
          logicalDay,
          nextReviewDay,
        );
      }

      const attempts = await repository.listAttempts(userId);
      const answeredCount = attempts.filter(
        (candidate) => candidate.sessionId === sessionId,
      ).length;
      const finished = answeredCount >= session.totalQuestions;
      if (finished && session.status !== 'finished') {
        await repository.finishSession(sessionId);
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
      const session = await repository.getSession(sessionId);
      if (!session || session.userId !== userId) return null;
      const attempt = await repository.getAttempt(sessionId, questionId);
      if (!attempt || attempt.userId !== userId) return null;
      if (!metacognitionMatchesResult(metacognition, attempt.correct)) return null;
      const context = await subjectContext();
      const weight = context.weights.get(attempt.subjectId) ?? 3;
      const nextReviewDay = nextReviewDayFor(attempt.logicalDay, metacognition, weight);
      await repository.setAttemptMetacognition(attempt.id, metacognition, nextReviewDay);
      await subjectProgress.setNextReviewDay(userId, attempt.subjectId, nextReviewDay);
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
