import { describe, expect, it } from 'vitest';

import {
  ACHIEVEMENTS,
  evaluateAchievements,
  type AchievementAttemptFact,
  type AchievementFacts,
} from '../achievements';

const nodes = [
  { id: 'cm', parentId: null, name: 'Clínica Médica' },
  { id: 'cm-neuro', parentId: 'cm', name: 'Neurologia' },
  { id: 'cm-neuro-meningite', parentId: 'cm-neuro', name: 'Meningites' },
  { id: 'ped', parentId: null, name: 'Pediatria' },
  { id: 'ped-neuro', parentId: 'ped', name: 'Neurologia' },
  { id: 'ped-neuro-meningite', parentId: 'ped-neuro', name: 'Meningite Bacteriana em Crianças' },
];

function attempt(partial: Partial<AchievementAttemptFact>): AchievementAttemptFact {
  return {
    questionId: 'q1',
    subjectId: 'cm-neuro-meningite',
    sessionId: 's1',
    correct: true,
    metacognition: 'correct',
    localDay: '2026-12-07',
    localHour: 10,
    at: '2026-12-07T13:00:00.000Z',
    ...partial,
  };
}

function facts(partial: Partial<AchievementFacts>): AchievementFacts {
  return { attempts: [], questions: [], catalogNodes: nodes, pendingReviews: 0, ...partial };
}

function byId(result: ReturnType<typeof evaluateAchievements>, id: string) {
  return result.find((entry) => entry.id === id)!;
}

describe('achievements catalog', () => {
  it('has the 40 approved achievements with art and two future ones', () => {
    expect(ACHIEVEMENTS).toHaveLength(40);
    expect(ACHIEVEMENTS.filter((a) => a.future).map((a) => a.id)).toEqual([
      'simulado-completo',
      'embaixador-do-pulso',
    ]);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(40);
    expect(ACHIEVEMENTS.every((a) => a.art.startsWith('/emblemas/'))).toBe(true);
  });
});

describe('evaluateAchievements', () => {
  it('sums a specialty across areas and ignores annulled questions', () => {
    const result = evaluateAchievements(
      facts({
        questions: [
          { id: 'q1', subjectId: 'cm-neuro-meningite', status: 'valid', process: 'SES-PE' },
          { id: 'q2', subjectId: 'ped-neuro-meningite', status: 'valid', process: 'SES-PE' },
          { id: 'q3', subjectId: 'ped-neuro-meningite', status: 'annulled', process: 'SES-PE' },
        ],
        attempts: [attempt({ questionId: 'q1' })],
      }),
    );
    expect(byId(result, 'mestre-neuroclinica')).toMatchObject({
      current: 1,
      target: 2,
      unlocked: false,
    });
    expect(byId(result, 'mestre-clinica-medica').unlocked).toBe(true);
    expect(byId(result, 'primeiro-pulso').unlocked).toBe(true);
  });

  it('never unlocks an empty scope', () => {
    const result = evaluateAchievements(facts({ attempts: [attempt({})] }));
    expect(byId(result, 'escudo-saude-coletiva')).toMatchObject({
      current: 0,
      target: 0,
      unlocked: false,
    });
    expect(byId(result, 'anjo-da-emergencia').unlocked).toBe(false);
  });

  it('tracks streaks, hours and weekend from local days', () => {
    const days = [
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
    ];
    const result = evaluateAchievements(
      facts({
        attempts: days.map((day, index) =>
          attempt({
            questionId: `q${index}`,
            localDay: day,
            localHour: index === 0 ? 2 : 10,
            at: `${day}T13:00:00.000Z`,
          }),
        ),
      }),
    );
    expect(byId(result, 'semana-perfeita').unlocked).toBe(true);
    expect(byId(result, 'madrugador').unlocked).toBe(true);
    expect(byId(result, 'coruja-da-noite').unlocked).toBe(false);
    expect(byId(result, 'fim-de-semana-sagrado').unlocked).toBe(true);
  });

  it('counts no-guess streaks, reviews and comebacks', () => {
    const attempts = [
      attempt({ questionId: 'q1', correct: false, metacognition: 'wrong', at: '2026-12-07T13:00:00.000Z' }),
      attempt({ questionId: 'q1', at: '2026-12-08T13:00:00.000Z' }),
      attempt({ questionId: 'q2', metacognition: 'guessed', at: '2026-12-08T14:00:00.000Z' }),
    ];
    const result = evaluateAchievements(facts({ attempts, pendingReviews: 3 }));
    expect(byId(result, 'sem-chute').current).toBe(1);
    expect(byId(result, 'memoria-de-elefante').current).toBe(1);
    expect(byId(result, 'volta-por-cima').current).toBe(1);
    expect(byId(result, 'revisao-em-dia').unlocked).toBe(false);
  });

  it('leaves answers to annulled questions out of the correctness rules', () => {
    const attempts = [
      attempt({ questionId: 'q-annulled', correct: false, metacognition: 'wrong', at: '2026-12-07T13:00:00.000Z' }),
      attempt({ questionId: 'q-annulled', at: '2026-12-08T13:00:00.000Z' }),
      attempt({ questionId: 'q-annulled', at: '2026-12-08T13:30:00.000Z' }),
      attempt({ questionId: 'q1', at: '2026-12-08T14:00:00.000Z' }),
    ];
    const questions = [
      { id: 'q-annulled', subjectId: 'cm-neuro-meningite', status: 'annulled', process: 'ENARE' },
      { id: 'q1', subjectId: 'cm-neuro-meningite', status: 'valid', process: 'ENARE' },
    ];
    const result = evaluateAchievements(facts({ attempts, questions }));
    expect(byId(result, 'sem-chute').current).toBe(1);
    expect(byId(result, 'volta-por-cima').current).toBe(0);
  });

  it('requires 45 correct in a rolling block of 50 in one session', () => {
    const attempts = Array.from({ length: 55 }, (_, index) =>
      attempt({
        questionId: `q${index}`,
        correct: index >= 5,
        metacognition: index >= 5 ? 'correct' : 'wrong',
        at: `2026-12-07T13:${String(index).padStart(2, '0')}:00.000Z`,
      }),
    );
    const result = evaluateAchievements(facts({ attempts }));
    expect(byId(result, 'precisao-cirurgica')).toMatchObject({ current: 45, unlocked: true });
  });

  it('completes a whole process and keeps future achievements locked', () => {
    const result = evaluateAchievements(
      facts({
        questions: [
          { id: 'q1', subjectId: 'cm-neuro-meningite', status: 'valid', process: 'SES-PE' },
          { id: 'q2', subjectId: 'ped-neuro-meningite', status: 'valid', process: 'ENARE' },
        ],
        attempts: [attempt({ questionId: 'q1' })],
      }),
    );
    expect(byId(result, 'especialista-em-banca').unlocked).toBe(true);
    expect(byId(result, 'simulado-completo').unlocked).toBe(false);
    expect(byId(result, 'embaixador-do-pulso').unlocked).toBe(false);
  });
});
