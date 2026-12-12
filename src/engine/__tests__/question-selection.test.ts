import { describe, expect, it } from 'vitest';

import {
  availableQuestionsForMode,
  composeGuidedDaySelection,
  orderSessionQuestionIds,
  selectManualQuestionIds,
  subjectQuestionAvailability,
  type QuestionAttemptHistory,
  type QuestionCandidate,
} from '../question-selection';

const logicalDay = '2026-12-11';

function candidate(
  id: string,
  subjectId: string,
  overrides: Partial<QuestionCandidate> = {},
): QuestionCandidate {
  return { id, subjectId, status: 'valid', year: 2025, ...overrides };
}

function attempt(
  questionId: string,
  overrides: Partial<QuestionAttemptHistory> = {},
): QuestionAttemptHistory {
  return {
    questionId,
    correct: false,
    metacognition: 'concept_error',
    logicalDay: '2026-12-04',
    nextReviewDay: '2026-12-11',
    createdAt: '2026-12-04T12:00:00.000Z',
    ...overrides,
  };
}

describe('subject question availability', () => {
  it('counts total, new, review and due review questions for one student', () => {
    const candidates = [
      candidate('q1', 'meningite'),
      candidate('q2', 'meningite'),
      candidate('q3', 'meningite'),
      candidate('q4', 'asma'),
    ];
    const attempts = [
      attempt('q1'),
      attempt('q2', {
        correct: true,
        metacognition: 'confident_correct',
        nextReviewDay: '2026-12-20',
      }),
      attempt('q2', {
        correct: true,
        metacognition: 'lucky_correct',
        nextReviewDay: '2026-12-10',
        createdAt: '2026-12-05T12:00:00.000Z',
      }),
    ];

    expect(subjectQuestionAvailability(candidates, attempts, logicalDay)).toEqual([
      {
        subjectId: 'asma',
        totalQuestions: 1,
        newQuestions: 1,
        reviewQuestions: 0,
        dueReviewQuestions: 0,
      },
      {
        subjectId: 'meningite',
        totalQuestions: 3,
        newQuestions: 1,
        reviewQuestions: 2,
        dueReviewQuestions: 2,
      },
    ]);
  });

  it('matches the 100 questions, 40 done, 60 new example in every mode', () => {
    const candidates = Array.from({ length: 100 }, (_, index) =>
      candidate(`meningite-${index + 1}`, 'meningite-infantil'),
    );
    const attempts = candidates.slice(0, 40).map((question) => attempt(question.id));
    const [availability] = subjectQuestionAvailability(candidates, attempts, logicalDay);

    expect(availability).toMatchObject({
      totalQuestions: 100,
      newQuestions: 60,
      reviewQuestions: 40,
    });
    expect(availableQuestionsForMode(availability, 'new_only')).toBe(60);
    expect(availableQuestionsForMode(availability, 'new_and_review')).toBe(100);
    expect(availableQuestionsForMode(availability, 'review_only')).toBe(40);
    expect(
      selectManualQuestionIds({
        candidates,
        attempts,
        mode: 'new_only',
        quantity: 100,
        logicalDay,
      }),
    ).toHaveLength(60);
    expect(
      selectManualQuestionIds({
        candidates,
        attempts,
        mode: 'new_and_review',
        quantity: 100,
        logicalDay,
      }),
    ).toHaveLength(100);
    expect(
      selectManualQuestionIds({
        candidates,
        attempts,
        mode: 'review_only',
        quantity: 100,
        logicalDay,
      }),
    ).toHaveLength(40);
  });
});

describe('manual question selection modes', () => {
  const candidates = [
    candidate('new-1', 'a'),
    candidate('new-2', 'a'),
    candidate('due-error', 'a'),
    candidate('future-guess', 'a'),
    candidate('due-confident', 'a'),
    candidate('future-confident', 'a'),
  ];
  const attempts = [
    attempt('due-error'),
    attempt('future-guess', {
      correct: true,
      metacognition: 'lucky_correct',
      nextReviewDay: '2026-12-18',
    }),
    attempt('due-confident', {
      correct: true,
      metacognition: 'confident_correct',
    }),
    attempt('future-confident', {
      correct: true,
      metacognition: 'confident_correct',
      nextReviewDay: '2026-12-25',
    }),
  ];

  it('selects only unseen questions in new-only mode', () => {
    expect(
      selectManualQuestionIds({
        candidates,
        attempts,
        mode: 'new_only',
        quantity: 10,
        logicalDay,
      }),
    ).toEqual(['new-1', 'new-2']);
  });

  it('prioritizes due errors and guesses in review-only mode', () => {
    expect(
      selectManualQuestionIds({
        candidates,
        attempts,
        mode: 'review_only',
        quantity: 10,
        logicalDay,
      }),
    ).toEqual(['due-error', 'future-guess', 'due-confident', 'future-confident']);
  });

  it('mixes new and review questions proportionally to availability', () => {
    const selected = selectManualQuestionIds({
      candidates,
      attempts,
      mode: 'new_and_review',
      quantity: 3,
      logicalDay,
    });
    expect(selected).toHaveLength(3);
    expect(selected.filter((id) => id.startsWith('new-'))).toHaveLength(1);
    expect(selected).toContain('due-error');
    expect(selected).toContain('future-guess');
  });
});

describe('guided day selection', () => {
  it('balances subjects, respects the daily maximum and the new/review split', () => {
    const candidates = [
      ...Array.from({ length: 10 }, (_, index) => candidate(`new-a-${index}`, 'new-a')),
      ...Array.from({ length: 10 }, (_, index) => candidate(`new-b-${index}`, 'new-b')),
      ...Array.from({ length: 10 }, (_, index) => candidate(`review-a-${index}`, 'review-a')),
      ...Array.from({ length: 10 }, (_, index) => candidate(`review-b-${index}`, 'review-b')),
    ];
    const attempts = candidates
      .filter((question) => question.subjectId.startsWith('review-'))
      .map((question) => attempt(question.id));

    const selection = composeGuidedDaySelection({
      logicalDay,
      dailyGoal: 20,
      subjects: [
        { subjectId: 'new-a', subjectName: 'Novo A', kind: 'new', requestedQuestions: 10 },
        { subjectId: 'review-a', subjectName: 'Revisão A', kind: 'review', requestedQuestions: 10 },
        { subjectId: 'new-b', subjectName: 'Novo B', kind: 'new', requestedQuestions: 10 },
        { subjectId: 'review-b', subjectName: 'Revisão B', kind: 'review', requestedQuestions: 10 },
      ],
      candidates,
      attempts,
    });

    expect(selection.questionIds).toHaveLength(20);
    expect(selection.newQuestions).toBe(10);
    expect(selection.reviewQuestions).toBe(10);
    expect(selection.allocations.map((allocation) => allocation.selectedQuestions)).toEqual([
      5, 5, 5, 5,
    ]);
  });

  it('prioritizes due not-confident reviews and unseen questions for new subjects', () => {
    const candidates = [
      candidate('review-confident', 'review-a'),
      candidate('review-due-error', 'review-a'),
      candidate('review-unseen', 'review-a'),
      candidate('new-seen', 'new-a'),
      candidate('new-unseen', 'new-a'),
    ];
    const attempts = [
      attempt('review-confident', {
        correct: true,
        metacognition: 'confident_correct',
        nextReviewDay: '2026-12-20',
      }),
      attempt('review-due-error'),
      attempt('new-seen'),
    ];

    const selection = composeGuidedDaySelection({
      logicalDay,
      dailyGoal: 2,
      subjects: [
        { subjectId: 'review-a', subjectName: 'Revisão A', kind: 'review', requestedQuestions: 1 },
        { subjectId: 'new-a', subjectName: 'Novo A', kind: 'new', requestedQuestions: 1 },
      ],
      candidates,
      attempts,
    });

    expect(selection.questionIds).toEqual(['review-due-error', 'new-unseen']);
  });

  it('fills shortages from other plan subjects of the same kind and reports missing subjects', () => {
    const candidates = [
      ...Array.from({ length: 10 }, (_, index) => candidate(`new-a-${index}`, 'new-a')),
      candidate('review-a-1', 'review-a'),
    ];
    const selection = composeGuidedDaySelection({
      logicalDay,
      dailyGoal: 15,
      subjects: [
        { subjectId: 'new-a', subjectName: 'Novo A', kind: 'new', requestedQuestions: 5 },
        { subjectId: 'new-b', subjectName: 'Novo B', kind: 'new', requestedQuestions: 5 },
        { subjectId: 'review-a', subjectName: 'Revisão A', kind: 'review', requestedQuestions: 5 },
      ],
      candidates,
      attempts: [attempt('review-a-1')],
    });

    expect(selection.newQuestions).toBe(10);
    expect(selection.reviewQuestions).toBe(1);
    expect(selection.questionIds).toHaveLength(11);
    expect(selection.missingSubjects.map((subject) => subject.subjectId)).toEqual(['new-b']);
    expect(selection.shortageSubjects.map((subject) => subject.subjectId)).toEqual([
      'new-b',
      'review-a',
    ]);
  });

  it('excludes annulled, outdated and problematic questions', () => {
    const selection = composeGuidedDaySelection({
      logicalDay,
      dailyGoal: 5,
      subjects: [
        { subjectId: 'new-a', subjectName: 'Novo A', kind: 'new', requestedQuestions: 5 },
      ],
      candidates: [
        candidate('valid', 'new-a'),
        candidate('annulled', 'new-a', { status: 'annulled' }),
        candidate('outdated', 'new-a', { status: 'outdated' }),
        candidate('problematic', 'new-a', { status: 'problematic' }),
      ],
      attempts: [],
    });

    expect(selection.questionIds).toEqual(['valid']);
  });
});


describe('orderSessionQuestionIds', () => {
  const subjectIdByQuestionId = new Map([
    ['m1', 'meningite'],
    ['p1', 'pneumonia'],
    ['m2', 'meningite'],
    ['p2', 'pneumonia'],
    ['a1', 'asma'],
  ]);
  const questionIds = ['m1', 'p1', 'm2', 'p2', 'a1'];

  it('groups subjects in the chosen order in sequential mode', () => {
    expect(
      orderSessionQuestionIds({
        questionIds,
        subjectIdByQuestionId,
        subjectOrder: ['pneumonia', 'meningite'],
        order: 'sequential',
      }),
    ).toEqual(['p1', 'p2', 'm1', 'm2', 'a1']);
  });

  it('keeps every question exactly once in random mode', () => {
    const ordered = orderSessionQuestionIds({
      questionIds,
      subjectIdByQuestionId,
      subjectOrder: [],
      order: 'random',
      random: () => 0,
    });
    expect([...ordered].sort()).toEqual([...questionIds].sort());
    expect(ordered).not.toEqual(questionIds);
  });
});
