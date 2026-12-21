import { describe, expect, it } from 'vitest';

import type { AccountService } from '@/modules/account/account.service';
import type { CatalogService } from '@/modules/catalog/catalog.service';
import type { SubjectProgressService } from '@/modules/subject-progress/subject-progress.service';

import type { QuestionRow } from '../question-bank.repository';
import {
  makeFakeDayPlanService,
  makeFakeQuestionBankRepository,
  makeFakeStreakRepository,
} from '@/modules/testing/fakes';
import { createStreakService } from '@/modules/streak/streak.service';
import {
  createQuestionBankService,
  type QuestionBankService,
} from '../question-bank.service';

function makeQuestion(id: string, overrides: Partial<QuestionRow> = {}): QuestionRow {
  return {
    id,
    subjectId: 'cm-a',
    statement: `Enunciado ${id}`,
    alternatives: ['A', 'B', 'C', 'D', 'E'],
    correctAlternative: 0,
    process: 'SES-PE',
    institution: null,
    board: 'IAUPE',
    year: 2025,
    examType: 'R1',
    status: 'valid',
    comment: 'Comentário',
    acceptedAlternatives: null,
    answerKey: 'final',
    source: 'imported',
    ...overrides,
  };
}

function makeService() {
  const repository = makeFakeQuestionBankRepository();
  repository.questions.push(
    makeQuestion('example-1', { process: null,
    institution: null, source: 'example' }),
    makeQuestion('double', { correctAlternative: 1, acceptedAlternatives: [1, 3] }),
    makeQuestion('annulled', { status: 'annulled' }),
    makeQuestion('preliminary', { answerKey: 'preliminary' }),
  );
  let nowMs = new Date('2026-12-11T09:00:00Z').getTime();
  const progressCalls: { subjectId: string; correct: boolean }[] = [];
  const reviewDayCalls: string[] = [];
  const service: QuestionBankService = createQuestionBankService({
    repository,
    catalog: {
      async getCurrentVersion() {
        return 1;
      },
      async getNodeLabels() {
        return new Map([['cm-a', 'Assunto A']]);
      },
      async getAncestorMap() {
        return new Map();
      },
      async getActiveSubjects() {
        return [];
      },
    } as unknown as CatalogService,
    subjectProgress: {
      async applyQuestionAttempt(_userId: string, subjectId: string, correct: boolean) {
        progressCalls.push({ subjectId, correct });
      },
      async setNextReviewDay(_userId: string, subjectId: string) {
        reviewDayCalls.push(subjectId);
      },
    } as unknown as SubjectProgressService,
    account: {} as unknown as AccountService,
    dayPlan: makeFakeDayPlanService({
      planId: 'plan-1',
      logicalDay: '2026-12-11',
      items: [],
    }),
    streak: createStreakService(makeFakeStreakRepository()),
    now: () => new Date(nowMs),
    logicalDayFor: async () => '2026-12-11',
  });
  return {
    service,
    repository,
    progressCalls,
    reviewDayCalls,
    advanceSeconds(seconds: number) {
      nowMs += seconds * 1000;
    },
  };
}

const COMMENTARY = {
  mainTheme: 'Tema',
  subtheme: null,
  specialty: 'Clínica Médica',
  correctExplanation: 'Explicação da correta.',
  alternativeExplanations: ['a', 'b', 'c', 'd', 'e'],
  keyPoints: null,
  keyConcept: null,
  references: null,
  examUrl: null,
  answerKeyUrl: null,
  reviewStatus: 'Comentário elaborado',
  updateNotes: 'Nota interna da auditoria',
};

async function startSession(
  service: QuestionBankService,
  overrides: { includeAnnulled?: boolean; excludePreliminary?: boolean } = {},
) {
  return service.createSession('user-1', {
    subjectIds: [],
    process: 'SES-PE',
    year: null,
    includeAnnulled: overrides.includeAnnulled ?? true,
    includeOutdated: false,
    includeProblematic: false,
    excludePreliminary: overrides.excludePreliminary ?? false,
    order: 'sequential',
    quantity: 3,
  });
}

describe('answer keys and commentary', () => {
  it('hides the key and the commentary until the question is answered', async () => {
    const { service, repository } = makeService();
    repository.commentaries.set('double', COMMENTARY);
    const session = await startSession(service);
    const unanswered = session.questions.find((question) => question.id === 'double');
    expect(unanswered).toMatchObject({
      correctAlternative: null,
      acceptedAlternatives: null,
      comment: null,
      commentary: null,
    });
  });

  it('counts any board-accepted alternative as correct and drops internal notes', async () => {
    const { service, repository } = makeService();
    repository.commentaries.set('double', COMMENTARY);
    const session = await startSession(service);
    const result = await service.answerQuestion('user-1', session.id, 'double', 3, 20);
    expect(result).toMatchObject({ correct: true, correctAlternative: 1, acceptedAlternatives: [1, 3] });
    expect(result?.commentary).toMatchObject({ correctExplanation: 'Explicação da correta.' });
    expect(result?.commentary).not.toHaveProperty('reviewStatus');
    expect(result?.commentary).not.toHaveProperty('updateNotes');

    const view = await service.getSession('user-1', session.id);
    const answered = view?.questions.find((question) => question.id === 'double');
    expect(answered?.commentary).toMatchObject({ correctExplanation: 'Explicação da correta.' });
    expect(answered?.commentary).not.toHaveProperty('updateNotes');

    await service.registerMetacognition('user-1', session.id, 'double', 'correct');
    const afterMetacognition = await service.getSession('user-1', session.id);
    expect(
      afterMetacognition?.questions.find((question) => question.id === 'double')?.commentary,
    ).toBeNull();
  });

  it('keeps the key and the commentary of a noted question hidden until it is answered', async () => {
    const { service, repository } = makeService();
    repository.commentaries.set('double', COMMENTARY);
    await service.createNote('user-1', 'double', 'Anotar antes de responder');
    const [beforeAnswer] = await service.listAnnotatedQuestions('user-1');
    expect(beforeAnswer).toMatchObject({
      answered: false,
      correctAlternative: null,
      acceptedAlternatives: [],
      comment: null,
      commentary: null,
    });

    const session = await startSession(service);
    await service.answerQuestion('user-1', session.id, 'double', 0, 20);
    const [afterAnswer] = await service.listAnnotatedQuestions('user-1');
    expect(afterAnswer).toMatchObject({ answered: true, correctAlternative: 1, acceptedAlternatives: [1, 3] });
    expect(afterAnswer.commentary).toMatchObject({ correctExplanation: 'Explicação da correta.' });
  });

  it('gives an annulled question no key and accepts any answer', async () => {
    const { service } = makeService();
    const session = await startSession(service);
    const result = await service.answerQuestion('user-1', session.id, 'annulled', 2, 20);
    expect(result).toMatchObject({ correct: true, correctAlternative: null, acceptedAlternatives: [] });
  });

  it('leaves annulled answers out of progress, review scheduling and statistics', async () => {
    const { service, progressCalls, reviewDayCalls } = makeService();
    const session = await startSession(service);
    await service.answerQuestion('user-1', session.id, 'annulled', 2, 20);
    await service.registerMetacognition('user-1', session.id, 'annulled', 'correct');
    expect(reviewDayCalls).toEqual([]);
    await service.answerQuestion('user-1', session.id, 'double', 0, 20);
    await service.registerMetacognition('user-1', session.id, 'double', 'wrong');
    expect(progressCalls).toEqual([{ subjectId: 'cm-a', correct: false }]);
    expect(reviewDayCalls).toEqual(['cm-a']);
    const statistics = await service.getStatistics('user-1');
    expect(statistics).toMatchObject({ totalAttempted: 1, totalCorrect: 0 });
  });

  it('does not count annulled answers as hits in the session counters', async () => {
    const { service } = makeService();
    const session = await startSession(service);
    await service.answerQuestion('user-1', session.id, 'annulled', 2, 20);
    await service.answerQuestion('user-1', session.id, 'double', 1, 20);
    const [ongoing] = await service.listOngoingSessions('user-1');
    expect(ongoing).toMatchObject({ answeredCount: 2, correctCount: 1 });
  });

  it('can leave out questions with a preliminary answer key', async () => {
    const { service } = makeService();
    const session = await startSession(service, { excludePreliminary: true });
    expect(session.questions.map((question) => question.id)).not.toContain('preliminary');
    expect(session.questions.find((question) => question.id === 'double')?.answerKey).toBe('final');
  });

  it('keeps questions with a preliminary answer key by default', async () => {
    const { service } = makeService();
    const session = await startSession(service);
    expect(session.questions.map((question) => question.id)).toContain('preliminary');
  });
});
