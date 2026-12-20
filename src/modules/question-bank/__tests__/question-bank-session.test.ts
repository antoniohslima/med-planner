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
  averageSecondsPerQuestion,
  clampDurationSeconds,
  createQuestionBankService,
  sessionElapsedSeconds,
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
    commentary: null,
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
    makeQuestion('q1'),
    makeQuestion('q2'),
    makeQuestion('q3'),
  );
  let nowMs = new Date('2026-12-11T09:00:00Z').getTime();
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
      async applyQuestionAttempt() {},
      async setNextReviewDay() {},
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
    advanceSeconds(seconds: number) {
      nowMs += seconds * 1000;
    },
  };
}

async function startSession(service: QuestionBankService) {
  return service.createSession('user-1', {
    subjectIds: [],
    process: 'SES-PE',
    year: null,
    includeAnnulled: false,
    includeOutdated: false,
    includeProblematic: false,
    quantity: 3,
  });
}

describe('pause and resume timing', () => {
  it('freezes the session clock while paused and averages recorded durations', async () => {
    const { service, advanceSeconds } = makeService();
    const session = await startSession(service);
    expect(session.totalQuestions).toBe(3);
    expect(session.status).toBe('in_progress');

    advanceSeconds(120);
    await service.answerQuestion('user-1', session.id, session.questions[0].id, 0, 90);
    advanceSeconds(60);
    const paused = await service.pauseSession('user-1', session.id, 0);
    expect(paused?.status).toBe('paused');
    expect(paused?.answeredCount).toBe(1);
    expect(paused?.elapsedSeconds).toBe(180);
    expect(paused?.averageSecondsPerQuestion).toBe(90);

    advanceSeconds(3600);
    const stillPaused = await service.getSession('user-1', session.id);
    expect(stillPaused?.elapsedSeconds).toBe(180);

    const resumed = await service.resumeSession('user-1', session.id);
    expect(resumed?.status).toBe('in_progress');
    expect(resumed?.elapsedSeconds).toBe(180);

    advanceSeconds(60);
    await service.answerQuestion('user-1', session.id, session.questions[1].id, 0, 50);
    const pausedAgain = await service.pauseSession('user-1', session.id, 1);
    expect(pausedAgain?.elapsedSeconds).toBe(240);
    expect(pausedAgain?.answeredCount).toBe(2);
    expect(pausedAgain?.averageSecondsPerQuestion).toBe(70);
  });

  it('pausing twice keeps the first frozen elapsed time', async () => {
    const { service, advanceSeconds } = makeService();
    const session = await startSession(service);
    advanceSeconds(30);
    const first = await service.pauseSession('user-1', session.id, 0);
    advanceSeconds(600);
    const second = await service.pauseSession('user-1', session.id, 0);
    expect(first?.elapsedSeconds).toBe(30);
    expect(second?.elapsedSeconds).toBe(30);
    expect(second?.status).toBe('paused');
  });
});

describe('ongoing sessions list', () => {
  it('lists unfinished sessions with progress and drops finished ones', async () => {
    const { service, advanceSeconds } = makeService();
    const session = await startSession(service);
    advanceSeconds(45);
    await service.answerQuestion('user-1', session.id, session.questions[0].id, 0, 40);
    await service.pauseSession('user-1', session.id, 0);

    const ongoing = await service.listOngoingSessions('user-1');
    expect(ongoing).toHaveLength(1);
    expect(ongoing[0].id).toBe(session.id);
    expect(ongoing[0].status).toBe('paused');
    expect(ongoing[0].answeredCount).toBe(1);
    expect(ongoing[0].totalQuestions).toBe(3);
    expect(ongoing[0].elapsedSeconds).toBe(45);
    expect(ongoing[0].averageSecondsPerQuestion).toBe(40);

    await service.resumeSession('user-1', session.id);
    await service.answerQuestion('user-1', session.id, session.questions[1].id, 0, 30);
    const finished = await service.answerQuestion(
      'user-1',
      session.id,
      session.questions[2].id,
      0,
      20,
    );
    expect(finished?.finished).toBe(true);
    expect(await service.listOngoingSessions('user-1')).toEqual([]);

    const view = await service.getSession('user-1', session.id);
    expect(view?.status).toBe('finished');
    expect(view?.averageSecondsPerQuestion).toBe(30);
  });

  it('auto-pauses a session left running without activity', async () => {
    const { service, advanceSeconds } = makeService();
    const session = await startSession(service);
    advanceSeconds(60);
    await service.answerQuestion('user-1', session.id, session.questions[0].id, 0, 55);
    advanceSeconds(2 * 3600);

    const ongoing = await service.listOngoingSessions('user-1');
    expect(ongoing).toHaveLength(1);
    expect(ongoing[0].status).toBe('paused');
    expect(ongoing[0].elapsedSeconds).toBe(60);
  });

  it('does not count an idle gap when the next answer arrives with nothing read in between', async () => {
    const { service, advanceSeconds } = makeService();
    const session = await startSession(service);
    advanceSeconds(60);
    await service.answerQuestion('user-1', session.id, session.questions[0].id, 0, 55);
    advanceSeconds(2 * 3600);
    await service.answerQuestion('user-1', session.id, session.questions[1].id, 0, 30);
    advanceSeconds(30);
    const finished = await service.answerQuestion(
      'user-1',
      session.id,
      session.questions[2].id,
      0,
      25,
    );
    expect(finished?.finished).toBe(true);

    const view = await service.getSession('user-1', session.id);
    expect(view?.status).toBe('finished');
    expect(view?.elapsedSeconds).toBe(90);
  });

  it('restarts the clock when answering a paused session', async () => {
    const { service, repository, advanceSeconds } = makeService();
    const session = await startSession(service);
    advanceSeconds(20);
    await service.pauseSession('user-1', session.id, 0);
    advanceSeconds(600);
    await service.answerQuestion('user-1', session.id, session.questions[0].id, 0, 15);
    expect(repository.sessions.get(session.id)?.status).toBe('in_progress');

    advanceSeconds(40);
    const view = await service.getSession('user-1', session.id);
    expect(view?.status).toBe('in_progress');
    expect(view?.elapsedSeconds).toBe(60);
  });

  it('starts the clock on resume for a legacy session without a running segment', async () => {
    const { service, repository, advanceSeconds } = makeService();
    const session = await startSession(service);
    Object.assign(repository.sessions.get(session.id)!, { lastResumedAt: null });

    await service.resumeSession('user-1', session.id);
    advanceSeconds(45);
    const view = await service.getSession('user-1', session.id);
    expect(view?.status).toBe('in_progress');
    expect(view?.elapsedSeconds).toBe(45);
  });
});

describe('resume position', () => {
  it('keeps the answered question until metacognition, then advances', async () => {
    const { service } = makeService();
    const session = await startSession(service);
    await service.answerQuestion('user-1', session.id, session.questions[0].id, 0, 35);
    await service.pauseSession('user-1', session.id, 0);

    const resumed = await service.resumeSession('user-1', session.id);
    expect(resumed?.currentPosition).toBe(0);
    expect(resumed?.questions[0].answered).toBe(true);
    expect(resumed?.questions[0].metacognition).toBeNull();
    expect(resumed?.questions[0].correctAlternative).toBe(0);

    await service.registerMetacognition(
      'user-1',
      session.id,
      session.questions[0].id,
      'correct',
    );
    await service.pauseSession('user-1', session.id, 1);
    const resumedAgain = await service.resumeSession('user-1', session.id);
    expect(resumedAgain?.currentPosition).toBe(1);
    expect(resumedAgain?.questions[1].answered).toBe(false);
  });

  it('does not expose another user session', async () => {
    const { service } = makeService();
    const session = await startSession(service);
    expect(await service.pauseSession('user-2', session.id, 0)).toBeNull();
    expect(await service.resumeSession('user-2', session.id)).toBeNull();
    expect(await service.listOngoingSessions('user-2')).toEqual([]);
  });
});

describe('timing helpers', () => {
  it('computes running elapsed only while in progress', () => {
    const startedAt = new Date('2026-12-11T09:00:00Z');
    const later = new Date('2026-12-11T09:02:00Z');
    expect(
      sessionElapsedSeconds(
        { status: 'in_progress', elapsedSeconds: 10, lastResumedAt: startedAt },
        later,
      ),
    ).toBe(130);
    expect(
      sessionElapsedSeconds(
        { status: 'paused', elapsedSeconds: 10, lastResumedAt: null },
        later,
      ),
    ).toBe(10);
    expect(
      sessionElapsedSeconds(
        { status: 'finished', elapsedSeconds: 10, lastResumedAt: null },
        later,
      ),
    ).toBe(10);
  });

  it('averages durations and falls back to elapsed per answer', () => {
    expect(
      averageSecondsPerQuestion(
        [{ durationSeconds: 60 }, { durationSeconds: null }, { durationSeconds: 30 }],
        999,
      ),
    ).toBe(45);
    expect(
      averageSecondsPerQuestion([{ durationSeconds: null }, { durationSeconds: null }], 100),
    ).toBe(50);
    expect(averageSecondsPerQuestion([], 100)).toBe(0);
  });

  it('clamps recorded durations', () => {
    expect(clampDurationSeconds(42.6)).toBe(43);
    expect(clampDurationSeconds(-5)).toBe(0);
    expect(clampDurationSeconds(999_999)).toBe(7200);
    expect(clampDurationSeconds(null)).toBeNull();
    expect(clampDurationSeconds(undefined)).toBeNull();
  });
});

describe('named blocks, order and annulled questions', () => {
  it('stores the block name and groups subjects in sequential order', async () => {
    const { service, repository } = makeService();
    repository.questions.push(
      makeQuestion('ped-1', { subjectId: 'ped-a' }),
      makeQuestion('cm-1', { subjectId: 'cm-a' }),
      makeQuestion('ped-2', { subjectId: 'ped-a' }),
      makeQuestion('cm-2', { subjectId: 'cm-a' }),
    );
    const session = await service.createSession('user-1', {
      subjectIds: ['ped-a', 'cm-a'],
      name: '  Pediatria   — semana 12 ',
      order: 'sequential',
      process: 'SES-PE',
      year: null,
      includeAnnulled: false,
      includeOutdated: false,
      includeProblematic: false,
      quantity: 7,
      mode: 'new_only',
    });
    expect(session.name).toBe('Pediatria — semana 12');
    expect(session.questions.map((question) => question.subjectId)).toEqual([
      'ped-a',
      'ped-a',
      'cm-a',
      'cm-a',
      'cm-a',
      'cm-a',
      'cm-a',
    ]);
    const ongoing = await service.listOngoingSessions('user-1');
    expect(ongoing[0].name).toBe('Pediatria — semana 12');
  });

  it('keeps annulled questions out unless explicitly included', async () => {
    const { service, repository } = makeService();
    repository.questions.push(
      makeQuestion('annulled-1', { status: 'annulled' }),
    );
    const base = {
      subjectIds: [],
      process: 'SES-PE',
      year: null,
      includeOutdated: false,
      includeProblematic: false,
      quantity: 10,
      mode: 'new_only' as const,
    };
    const withoutAnnulled = await service.createSession('user-1', {
      ...base,
      includeAnnulled: false,
    });
    expect(
      withoutAnnulled.questions.some((question) => question.id === 'annulled-1'),
    ).toBe(false);
    const withAnnulled = await service.createSession('user-1', {
      ...base,
      includeAnnulled: true,
    });
    expect(
      withAnnulled.questions.some((question) => question.id === 'annulled-1'),
    ).toBe(true);
  });
});
