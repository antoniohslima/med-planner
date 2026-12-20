import { describe, expect, it } from 'vitest';

import type { QuestionRow } from '../question-bank.repository';
import {
  allowedStatuses,
  metacognitionMatchesResult,
  nextReviewDayFor,
  normalizeMetacognition,
  selectQuestions,
} from '../question-bank.service';
import { EXAMPLE_QUESTIONS } from '../example-questions';

function makeQuestion(overrides: Partial<QuestionRow> = {}): QuestionRow {
  return {
    id: 'q1',
    subjectId: 'cm-a',
    statement: 'Enunciado',
    alternatives: ['A', 'B', 'C', 'D', 'E'],
    correctAlternative: 0,
    process: null,
    institution: null,
    board: null,
    year: null,
    examType: 'R1',
    status: 'valid',
    comment: null,
    commentary: null,
    acceptedAlternatives: null,
    answerKey: 'final',
    source: 'example',
    ...overrides,
  };
}

describe('allowedStatuses', () => {
  it('excludes annulled, outdated and problematic by default', () => {
    expect(
      allowedStatuses({
        includeAnnulled: false,
        includeOutdated: false,
        includeProblematic: false,
      }),
    ).toEqual(['valid']);
  });

  it('includes flagged statuses only when requested', () => {
    expect(
      allowedStatuses({
        includeAnnulled: true,
        includeOutdated: false,
        includeProblematic: true,
      }),
    ).toEqual(['valid', 'annulled', 'problematic']);
  });
});

describe('selectQuestions', () => {
  const questions = [
    makeQuestion({ id: 'valid-cm', subjectId: 'cm-a' }),
    makeQuestion({ id: 'annulled-cm', subjectId: 'cm-a', status: 'annulled' }),
    makeQuestion({ id: 'valid-ped', subjectId: 'ped-a', process: 'SES-PE', year: 2025 }),
  ];
  const baseInput = {
    subjectIds: [],
    institution: null,
    year: null,
    includeAnnulled: false,
    includeOutdated: false,
    includeProblematic: false,
    quantity: 10,
  };

  it('filters annulled questions by default', () => {
    const selected = selectQuestions(questions, baseInput, null);
    expect(selected.map((question) => question.id)).toEqual(['valid-cm', 'valid-ped']);
  });

  it('filters by subject set, process and year', () => {
    const selected = selectQuestions(
      questions,
      { ...baseInput, process: 'SES-PE', year: 2025 },
      new Set(['ped-a']),
    );
    expect(selected.map((question) => question.id)).toEqual(['valid-ped']);
  });
});

describe('nextReviewDayFor', () => {
  it('returns in 7 days for guessed and wrong answers', () => {
    expect(nextReviewDayFor('2026-12-11', 'guessed', 3)).toBe('2026-12-18');
    expect(nextReviewDayFor('2026-12-11', 'wrong', 3)).toBe('2026-12-18');
    expect(nextReviewDayFor('2026-12-11', null, 3)).toBe('2026-12-18');
  });

  it('uses the subject cadence after a correct answer', () => {
    expect(nextReviewDayFor('2026-12-11', 'correct', 5)).toBe('2026-12-21');
    expect(nextReviewDayFor('2026-12-11', 'correct', 1)).toBe('2027-01-25');
  });

  it('keeps legacy metacognition values readable for scheduling', () => {
    expect(nextReviewDayFor('2026-12-11', 'lucky_correct', 3)).toBe('2026-12-18');
    expect(nextReviewDayFor('2026-12-11', 'concept_error', 3)).toBe('2026-12-18');
    expect(nextReviewDayFor('2026-12-11', 'distraction_error', 3)).toBe('2026-12-18');
    expect(nextReviewDayFor('2026-12-11', 'confident_correct', 5)).toBe('2026-12-21');
  });
});

describe('three-button metacognition', () => {
  it('accepts only coherent choices for the result', () => {
    expect(metacognitionMatchesResult('correct', true)).toBe(true);
    expect(metacognitionMatchesResult('guessed', true)).toBe(true);
    expect(metacognitionMatchesResult('wrong', true)).toBe(false);
    expect(metacognitionMatchesResult('wrong', false)).toBe(true);
    expect(metacognitionMatchesResult('guessed', false)).toBe(true);
    expect(metacognitionMatchesResult('correct', false)).toBe(false);
  });

  it('maps the four legacy values to wrong, correct and guessed', () => {
    expect(normalizeMetacognition('confident_correct')).toBe('correct');
    expect(normalizeMetacognition('lucky_correct')).toBe('guessed');
    expect(normalizeMetacognition('concept_error')).toBe('wrong');
    expect(normalizeMetacognition('distraction_error')).toBe('wrong');
    expect(normalizeMetacognition(null)).toBeNull();
    expect(metacognitionMatchesResult('lucky_correct', false)).toBe(true);
    expect(metacognitionMatchesResult('concept_error', true)).toBe(false);
  });
});

describe('EXAMPLE_QUESTIONS', () => {
  it('has 24 original example questions spread across the four great areas', () => {
    expect(EXAMPLE_QUESTIONS).toHaveLength(24);
    const areas = new Set(EXAMPLE_QUESTIONS.map((question) => question.subjectId.split('-')[0]));
    expect(areas).toEqual(new Set(['cm', 'cc', 'go', 'ped']));
    for (const question of EXAMPLE_QUESTIONS) {
      expect(question.alternatives).toHaveLength(5);
      expect(question.correctAlternative).toBeGreaterThanOrEqual(0);
      expect(question.correctAlternative).toBeLessThanOrEqual(4);
      expect(question.comment.length).toBeGreaterThan(0);
    }
    const ids = new Set(EXAMPLE_QUESTIONS.map((question) => question.id));
    expect(ids.size).toBe(24);
  });
});
