import { describe, expect, it } from 'vitest';

import type { AccountService } from '@/modules/account/account.service';
import type { CatalogService } from '@/modules/catalog/catalog.service';
import { createStreakService } from '@/modules/streak/streak.service';
import { createSubjectProgressService } from '@/modules/subject-progress/subject-progress.service';
import {
  makeFakeDayPlanService,
  makeFakeQuestionBankRepository,
  makeFakeStreakRepository,
  makeFakeSubjectProgressRepository,
} from '@/modules/testing/fakes';

import type {
  QuestionAttemptRow,
  QuestionRow,
} from '../question-bank.repository';
import {
  createQuestionBankService,
  type QuestionBankService,
} from '../question-bank.service';

const logicalDay = '2026-12-11';

function makeQuestion(id: string, subjectId: string): QuestionRow {
  return {
    id,
    subjectId,
    statement: `Enunciado ${id}`,
    alternatives: ['A', 'B', 'C', 'D', 'E'],
    correctAlternative: 0,
    process: subjectId === 'meningite-infantil' ? 'SES-PE' : null,
    institution: null,
    board: subjectId === 'meningite-infantil' ? 'IAUPE' : null,
    year: 2025,
    examType: 'R1',
    status: 'valid',
    comment: 'Comentário',
    commentary: null,
    acceptedAlternatives: null,
    answerKey: 'final',
    source: subjectId === 'meningite-infantil' ? 'imported' : 'example',
  };
}

function makeAttempt(
  question: QuestionRow,
  overrides: Partial<QuestionAttemptRow> = {},
): QuestionAttemptRow {
  return {
    id: `attempt-${question.id}`,
    userId: 'user-1',
    sessionId: null,
    questionId: question.id,
    subjectId: question.subjectId,
    chosenAlternative: 1,
    correct: false,
    metacognition: 'wrong',
    logicalDay: '2026-12-04',
    nextReviewDay: logicalDay,
    durationSeconds: 45,
    createdAt: new Date('2026-12-04T12:00:00Z'),
    ...overrides,
  };
}

function makeService() {
  const repository = makeFakeQuestionBankRepository();
  const dayPlan = makeFakeDayPlanService({
    planId: 'plan-1',
    logicalDay,
    items: [
      {
        id: 'item-new',
        planId: 'plan-1',
        subjectId: 'new-a',
        blocks: 1,
        origin: 'priority',
        factors: { kind: 'new', subjectName: 'Assunto novo' },
        status: 'pending',
      },
      {
        id: 'item-review',
        planId: 'plan-1',
        subjectId: 'review-a',
        blocks: 1,
        origin: 'mandatory',
        factors: { kind: 'review', subjectName: 'Assunto de revisão' },
        status: 'pending',
      },
      {
        id: 'item-missing',
        planId: 'plan-1',
        subjectId: 'missing-a',
        blocks: 1,
        origin: 'priority',
        factors: { kind: 'new', subjectName: 'Assunto sem questões' },
        status: 'pending',
      },
    ],
  });
  const streakRepository = makeFakeStreakRepository();
  const streak = createStreakService(streakRepository);
  const subjectProgress = createSubjectProgressService(
    makeFakeSubjectProgressRepository(),
  );
  const service: QuestionBankService = createQuestionBankService({
    repository,
    catalog: {
      async getCurrentVersion() {
        return 1;
      },
      async getNodeLabels() {
        return new Map([
          ['new-a', 'Assunto novo'],
          ['review-a', 'Assunto de revisão'],
          ['missing-a', 'Assunto sem questões'],
          ['meningite-infantil', 'Meningite na infância'],
          ['tomorrow-a', 'Assunto de amanhã'],
        ]);
      },
      async getAncestorMap() {
        return new Map();
      },
      async getActiveSubjects() {
        return [
          { subjectId: 'new-a', weight: 3 },
          { subjectId: 'review-a', weight: 3 },
          { subjectId: 'missing-a', weight: 3 },
          { subjectId: 'meningite-infantil', weight: 3 },
          { subjectId: 'tomorrow-a', weight: 3 },
        ];
      },
    } as unknown as CatalogService,
    subjectProgress,
    account: {
      async getEffectivePreferences() {
        return { dailyGoal: 15, focusAreas: [], timezone: 'America/Recife' };
      },
    } as unknown as AccountService,
    dayPlan,
    streak,
    now: () => new Date('2026-12-11T12:00:00Z'),
    logicalDayFor: async () => logicalDay,
  });
  return { service, repository, dayPlan, streak, subjectProgress };
}

describe('guided day session', () => {
  it('builds from the plan, reports missing subjects and reuses today session', async () => {
    const { service, repository } = makeService();
    const newQuestions = Array.from({ length: 5 }, (_, index) =>
      makeQuestion(`new-${index}`, 'new-a'),
    );
    const reviewQuestions = Array.from({ length: 5 }, (_, index) =>
      makeQuestion(`review-${index}`, 'review-a'),
    );
    repository.questions.push(...newQuestions, ...reviewQuestions);
    repository.attempts.push(
      ...reviewQuestions.map((question, index) =>
        makeAttempt(question, {
          correct: index === 0,
          chosenAlternative: index === 0 ? 0 : 1,
          metacognition: index === 0 ? 'guessed' : 'wrong',
        }),
      ),
    );

    const started = await service.startGuidedDay('user-1');
    expect(started.created).toBe(true);
    expect(started.session?.kind).toBe('guided_day');
    expect(started.session?.logicalDay).toBe(logicalDay);
    expect(started.session?.totalQuestions).toBe(10);
    expect(started.guided?.newQuestions).toBe(5);
    expect(started.guided?.reviewQuestions).toBe(5);
    expect(started.guided?.missingSubjects.map((subject) => subject.subjectName)).toEqual([
      'Assunto sem questões',
    ]);

    const startedAgain = await service.startGuidedDay('user-1');
    expect(startedAgain.created).toBe(false);
    expect(startedAgain.session?.id).toBe(started.session?.id);
    expect((await service.getGuidedDay('user-1')).session?.id).toBe(started.session?.id);
    expect(await service.listOngoingSessions('user-1')).toEqual([
      expect.objectContaining({ kind: 'guided_day', logicalDay }),
    ]);
  });

  it('marks plan subjects done, updates streak and summarizes tomorrow reviews', async () => {
    const { service, repository, dayPlan, streak, subjectProgress } = makeService();
    const newQuestions = Array.from({ length: 5 }, (_, index) =>
      makeQuestion(`new-${index}`, 'new-a'),
    );
    const reviewQuestions = Array.from({ length: 5 }, (_, index) =>
      makeQuestion(`review-${index}`, 'review-a'),
    );
    const tomorrowQuestion = makeQuestion('tomorrow-1', 'tomorrow-a');
    repository.questions.push(...newQuestions, ...reviewQuestions, tomorrowQuestion);
    repository.attempts.push(
      ...reviewQuestions.map((question) => makeAttempt(question)),
      makeAttempt(tomorrowQuestion, { nextReviewDay: '2026-12-12' }),
    );

    const started = await service.startGuidedDay('user-1');
    const session = started.session!;
    for (const question of session.questions.filter(
      (candidate) => candidate.subjectId === 'new-a',
    )) {
      await service.answerQuestion('user-1', session.id, question.id, 0, 40);
      await service.registerMetacognition('user-1', session.id, question.id, 'correct');
    }

    const plan = await dayPlan.getPlanView('user-1', logicalDay);
    expect(plan?.items.find((item) => item.subjectId === 'new-a')?.status).toBe('done');
    expect(plan?.items.find((item) => item.subjectId === 'review-a')?.status).toBe(
      'pending',
    );
    expect((await streak.getSnapshot('user-1')).currentStreak).toBe(1);
    expect(
      (await subjectProgress.getForSubjects('user-1', ['new-a']))[0]
        .questionsAttempted,
    ).toBe(5);

    const view = await service.getSession('user-1', session.id);
    expect(view?.guided?.tomorrowSubjects).toEqual([
      { subjectId: 'tomorrow-a', subjectName: 'Assunto de amanhã', questions: 1 },
    ]);
  });

  it('does not create an empty guided session when the acervo has no plan questions', async () => {
    const { service, repository } = makeService();
    repository.questions.push(makeQuestion('example-1', 'other-a'));

    const result = await service.startGuidedDay('user-1');
    expect(result.session).toBeNull();
    expect(result.guided?.missingSubjects).toHaveLength(3);
    expect(await service.listOngoingSessions('user-1')).toEqual([]);
  });
});

describe('manual availability counts and modes', () => {
  it('shows 60 new and 100 total after doing 40 of 100 meningitis questions', async () => {
    const { service, repository } = makeService();
    const meningitisQuestions = Array.from({ length: 100 }, (_, index) =>
      makeQuestion(`meningite-${index + 1}`, 'meningite-infantil'),
    );
    repository.questions.push(
      makeQuestion('example-1', 'other-a'),
      ...meningitisQuestions,
    );
    repository.attempts.push(
      ...meningitisQuestions.slice(0, 40).map((question) => makeAttempt(question)),
    );

    const filters = await service.getFilters('user-1', { process: 'SES-PE' });
    expect(filters.subjectAvailability).toEqual([
      {
        subjectId: 'meningite-infantil',
        totalQuestions: 100,
        newQuestions: 60,
        reviewQuestions: 40,
        dueReviewQuestions: 40,
      },
    ]);

    const baseInput = {
      subjectIds: ['meningite-infantil'],
      process: 'SES-PE',
      year: null,
      includeAnnulled: false,
      includeOutdated: false,
      includeProblematic: false,
      quantity: 100,
    };
    const newOnly = await service.createSession('user-1', {
      ...baseInput,
      mode: 'new_only',
    });
    expect(newOnly.totalQuestions).toBe(60);
    expect(
      newOnly.questions.every(
        (question) => Number(question.id.split('-')[1]) > 40,
      ),
    ).toBe(true);

    const reviewOnly = await service.createSession('user-1', {
      ...baseInput,
      mode: 'review_only',
    });
    expect(reviewOnly.totalQuestions).toBe(40);
    expect(
      reviewOnly.questions.every(
        (question) => Number(question.id.split('-')[1]) <= 40,
      ),
    ).toBe(true);

    const mixed = await service.createSession('user-1', {
      ...baseInput,
      mode: 'new_and_review',
    });
    expect(mixed.totalQuestions).toBe(100);
  });
});

describe('three-button metacognition in sessions', () => {
  it('rejects incoherent choices and reads legacy values as guessed', async () => {
    const { service, repository } = makeService();
    const question = makeQuestion('legacy-1', 'new-a');
    repository.questions.push(question);
    const session = await service.createSession('user-1', {
      subjectIds: ['new-a'],
      institution: null,
      year: null,
      includeAnnulled: false,
      includeOutdated: false,
      includeProblematic: false,
      quantity: 1,
      mode: 'new_only',
    });

    await service.answerQuestion('user-1', session.id, question.id, 1, 30);
    expect(
      await service.registerMetacognition('user-1', session.id, question.id, 'correct'),
    ).toBeNull();
    expect(
      await service.registerMetacognition('user-1', session.id, question.id, 'guessed'),
    ).toEqual({ nextReviewDay: '2026-12-18' });
    expect(repository.attempts.at(-1)?.metacognition).toBe('guessed');

    repository.attempts.at(-1)!.metacognition = 'lucky_correct';
    const view = await service.getSession('user-1', session.id);
    expect(view?.questions[0].metacognition).toBe('guessed');
  });
});
