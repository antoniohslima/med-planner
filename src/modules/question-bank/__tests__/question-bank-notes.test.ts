import { describe, expect, it } from 'vitest';

import type { AccountService } from '@/modules/account/account.service';
import type { CatalogService } from '@/modules/catalog/catalog.service';
import type { SubjectProgressService } from '@/modules/subject-progress/subject-progress.service';
import {
  makeFakeDayPlanService,
  makeFakeQuestionBankRepository,
  makeFakeStreakRepository,
} from '@/modules/testing/fakes';
import { createStreakService } from '@/modules/streak/streak.service';

import type { QuestionRow } from '../question-bank.repository';
import {
  createQuestionBankService,
  highlightRangeIsValid,
  normalizeNoteBody,
  type QuestionBankService,
} from '../question-bank.service';

function makeQuestion(id: string, overrides: Partial<QuestionRow> = {}): QuestionRow {
  return {
    id,
    subjectId: 'cm-a',
    statement: 'Paciente com pressão arterial elevada e proteinúria.',
    alternatives: ['Pré-eclâmpsia', 'Eclâmpsia', 'HELLP', 'Hipertensão crônica', 'Nenhuma'],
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
    makeQuestion('q1'),
    makeQuestion('q2', {
      subjectId: 'ped-a',
      statement: 'Criança com sibilância recorrente.',
      process: 'FMUSP',
      institution: 'FMUSP',
      board: 'FUVEST',
    }),
  );
  let nowMs = new Date('2026-12-11T09:00:00Z').getTime();
  const service: QuestionBankService = createQuestionBankService({
    repository,
    catalog: {
      async getCurrentVersion() {
        return 1;
      },
      async getNodeLabels() {
        return new Map([
          ['cm-a', 'Pré-eclâmpsia'],
          ['ped-a', 'Asma'],
        ]);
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

describe('personal notes', () => {
  it('creates, lists, edits and deletes multiple notes per question', async () => {
    const { service, advanceSeconds } = makeService();
    const first = await service.createNote('user-1', 'q1', '  Pegadinha: proteinúria  ');
    advanceSeconds(60);
    const second = await service.createNote('user-1', 'q1', 'Revisar critérios de gravidade');
    expect(first?.body).toBe('Pegadinha: proteinúria');
    expect(second).not.toBeNull();

    const listed = await service.listNotesForQuestion('user-1', 'q1');
    expect(listed.map((note) => note.body)).toEqual([
      'Revisar critérios de gravidade',
      'Pegadinha: proteinúria',
    ]);

    advanceSeconds(60);
    const edited = await service.updateNote('user-1', first!.id, 'Pegadinha editada');
    expect(edited?.body).toBe('Pegadinha editada');
    expect(edited!.updatedAt > edited!.createdAt).toBe(true);

    expect(await service.deleteNote('user-1', second!.id)).toBe(true);
    expect(await service.listNotesForQuestion('user-1', 'q1')).toHaveLength(1);
    expect(await service.deleteNote('user-1', second!.id)).toBe(false);
  });

  it('rejects empty notes and notes for unknown questions', async () => {
    const { service } = makeService();
    expect(await service.createNote('user-1', 'q1', '   ')).toBeNull();
    expect(await service.createNote('user-1', 'missing', 'nota')).toBeNull();
    expect(normalizeNoteBody('x'.repeat(5001))).toBeNull();
  });

  it('keeps notes isolated between users', async () => {
    const { service } = makeService();
    const note = await service.createNote('user-1', 'q1', 'Minha nota');
    expect(await service.listNotesForQuestion('user-2', 'q1')).toEqual([]);
    expect(await service.updateNote('user-2', note!.id, 'invadida')).toBeNull();
    expect(await service.deleteNote('user-2', note!.id)).toBe(false);
    expect(await service.listAnnotatedQuestions('user-2')).toEqual([]);
    expect((await service.listNotesForQuestion('user-1', 'q1'))[0].body).toBe('Minha nota');
  });

  it('groups annotated questions with the question, notes and highlights, newest first', async () => {
    const { service, advanceSeconds } = makeService();
    await service.createNote('user-1', 'q1', 'Nota antiga');
    advanceSeconds(3600);
    await service.createNote('user-1', 'q2', 'Sibilância em lactente');
    await service.createHighlight('user-1', {
      questionId: 'q2',
      field: 'statement',
      alternativeIndex: null,
      startOffset: 12,
      endOffset: 22,
      color: 'green',
    });

    const annotated = await service.listAnnotatedQuestions('user-1');
    expect(annotated.map((question) => question.id)).toEqual(['q2', 'q1']);
    expect(annotated[0].subjectName).toBe('Asma');
    expect(annotated[0].process).toBe('FMUSP');
    expect(annotated[0].notes).toHaveLength(1);
    expect(annotated[0].highlights).toHaveLength(1);
    expect(annotated[0].answered).toBe(false);
    expect(annotated[0].correctAlternative).toBeNull();
  });

  it('searches annotated questions by note text, subject and process, ignoring accents', async () => {
    const { service } = makeService();
    await service.createNote('user-1', 'q1', 'Lembrar do sulfato de magnésio');
    await service.createNote('user-1', 'q2', 'Revisar GINA');

    expect(
      (await service.listAnnotatedQuestions('user-1', 'magnesio')).map((q) => q.id),
    ).toEqual(['q1']);
    expect(
      (await service.listAnnotatedQuestions('user-1', 'asma')).map((q) => q.id),
    ).toEqual(['q2']);
    expect(
      (await service.listAnnotatedQuestions('user-1', 'SES-PE')).map((q) => q.id),
    ).toEqual(['q1']);
    expect(await service.listAnnotatedQuestions('user-1', 'nada a ver')).toEqual([]);
  });
});

describe('question highlights', () => {
  it('creates, lists and deletes highlights on statement and alternatives', async () => {
    const { service } = makeService();
    const statementHighlight = await service.createHighlight('user-1', {
      questionId: 'q1',
      field: 'statement',
      alternativeIndex: null,
      startOffset: 13,
      endOffset: 30,
      color: 'yellow',
    });
    const alternativeHighlight = await service.createHighlight('user-1', {
      questionId: 'q1',
      field: 'alternative',
      alternativeIndex: 0,
      startOffset: 0,
      endOffset: 4,
      color: 'pink',
    });
    expect(statementHighlight?.color).toBe('yellow');
    expect(alternativeHighlight?.alternativeIndex).toBe(0);
    expect(await service.listHighlights('user-1', 'q1')).toHaveLength(2);
    expect(await service.listHighlights('user-1', 'q2')).toEqual([]);

    expect(await service.deleteHighlight('user-1', statementHighlight!.id)).toBe(true);
    expect(await service.listHighlights('user-1', 'q1')).toHaveLength(1);
  });

  it('rejects invalid ranges and field/alternative mismatches', async () => {
    const { service } = makeService();
    const base = {
      questionId: 'q1',
      field: 'statement' as const,
      alternativeIndex: null,
      startOffset: 0,
      endOffset: 5,
      color: 'blue' as const,
    };
    expect(await service.createHighlight('user-1', { ...base, endOffset: 9999 })).toBeNull();
    expect(await service.createHighlight('user-1', { ...base, startOffset: 5, endOffset: 5 })).toBeNull();
    expect(await service.createHighlight('user-1', { ...base, alternativeIndex: 1 })).toBeNull();
    expect(
      await service.createHighlight('user-1', {
        ...base,
        field: 'alternative',
        alternativeIndex: null,
      }),
    ).toBeNull();
    expect(
      await service.createHighlight('user-1', {
        ...base,
        field: 'alternative',
        alternativeIndex: 9,
      }),
    ).toBeNull();
    expect(await service.createHighlight('user-1', { ...base, questionId: 'missing' })).toBeNull();
    expect(highlightRangeIsValid(makeQuestion('q1'), base)).toBe(true);
  });

  it('keeps highlights isolated between users', async () => {
    const { service } = makeService();
    const highlight = await service.createHighlight('user-1', {
      questionId: 'q1',
      field: 'statement',
      alternativeIndex: null,
      startOffset: 0,
      endOffset: 8,
      color: 'green',
    });
    expect(await service.listHighlights('user-2', 'q1')).toEqual([]);
    expect(await service.deleteHighlight('user-2', highlight!.id)).toBe(false);
    expect(await service.listHighlights('user-1', 'q1')).toHaveLength(1);
  });

  it('brings notes and highlights along when a session question loads', async () => {
    const { service } = makeService();
    await service.createNote('user-1', 'q1', 'Nota da sessão');
    await service.createHighlight('user-1', {
      questionId: 'q1',
      field: 'statement',
      alternativeIndex: null,
      startOffset: 0,
      endOffset: 8,
      color: 'yellow',
    });
    const session = await service.createSession('user-1', {
      subjectIds: [],
      process: 'SES-PE',
      year: null,
      includeAnnulled: false,
      includeOutdated: false,
      includeProblematic: false,
      quantity: 1,
    });
    expect(session.questions[0].id).toBe('q1');
    expect(session.questions[0].notes.map((note) => note.body)).toEqual(['Nota da sessão']);
    expect(session.questions[0].highlights).toHaveLength(1);

    const otherSession = await service.createSession('user-2', {
      subjectIds: [],
      process: 'SES-PE',
      year: null,
      includeAnnulled: false,
      includeOutdated: false,
      includeProblematic: false,
      quantity: 1,
    });
    expect(otherSession.questions[0].notes).toEqual([]);
    expect(otherSession.questions[0].highlights).toEqual([]);
  });
});
