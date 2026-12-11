import { describe, expect, it } from 'vitest';

import { buildAreaQuestionProgress } from '../area-question-progress';

const areas = [
  { areaId: 'clinica-medica', name: 'Clínica Médica' },
  { areaId: 'pediatria', name: 'Pediatria' },
  { areaId: 'preventiva', name: 'Preventiva & Social' },
];

const rootIdBySubjectId = new Map([
  ['meningite-adulto', 'clinica-medica'],
  ['asma', 'clinica-medica'],
  ['meningite-pediatrica', 'pediatria'],
]);

describe('buildAreaQuestionProgress', () => {
  it('soma assuntos na grande área e calcula percentuais e acertos', () => {
    const progress = buildAreaQuestionProgress({
      areas,
      rootIdBySubjectId,
      countsBySubject: [
        { subjectId: 'meningite-adulto', totalQuestions: 40, doneQuestions: 10, attempts: 12, correctAttempts: 9 },
        { subjectId: 'asma', totalQuestions: 60, doneQuestions: 40, attempts: 40, correctAttempts: 28 },
        { subjectId: 'meningite-pediatrica', totalQuestions: 30, doneQuestions: 30, attempts: 35, correctAttempts: 35 },
      ],
    });

    expect(progress.areas[0]).toMatchObject({
      name: 'Clínica Médica',
      doneQuestions: 50,
      totalQuestions: 100,
      remainingQuestions: 50,
      percent: 50,
      accuracyPercent: 71,
    });
    expect(progress.areas[1]).toMatchObject({ percent: 100, remainingQuestions: 0, accuracyPercent: 100 });
    expect(progress).toMatchObject({ doneQuestions: 80, totalQuestions: 130, remainingQuestions: 50, percent: 62 });
  });

  it('área sem questões e aluno sem respostas ficam zerados sem quebrar', () => {
    const progress = buildAreaQuestionProgress({
      areas,
      rootIdBySubjectId,
      countsBySubject: [
        { subjectId: 'asma', totalQuestions: 10, doneQuestions: 0, attempts: 0, correctAttempts: 0 },
      ],
    });

    expect(progress.areas[0]).toMatchObject({ percent: 0, accuracyPercent: null });
    expect(progress.areas[2]).toMatchObject({
      name: 'Preventiva & Social',
      doneQuestions: 0,
      totalQuestions: 0,
      percent: 0,
      accuracyPercent: null,
    });
    expect(progress.percent).toBe(0);
  });

  it('ignora assuntos fora do catálogo e nunca passa de 100%', () => {
    const progress = buildAreaQuestionProgress({
      areas,
      rootIdBySubjectId,
      countsBySubject: [
        { subjectId: 'desconhecido', totalQuestions: 999, doneQuestions: 999, attempts: 999, correctAttempts: 999 },
        { subjectId: 'asma', totalQuestions: 10, doneQuestions: 12, attempts: 12, correctAttempts: 12 },
      ],
    });

    expect(progress.totalQuestions).toBe(10);
    expect(progress.doneQuestions).toBe(10);
    expect(progress.percent).toBe(100);
  });
});
