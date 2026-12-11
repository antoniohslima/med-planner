import { describe, expect, it } from 'vitest';

import {
  PROVISIONAL_REVIEW_INTERVAL_CONFIG,
  reviewIntervalDays,
  type ReviewIntervalConfig,
} from '../review-intervals';

describe('provisional review interval config', () => {
  it('keeps the current provisional return intervals in one place', () => {
    expect(PROVISIONAL_REVIEW_INTERVAL_CONFIG.guessedDays).toBe(7);
    expect(PROVISIONAL_REVIEW_INTERVAL_CONFIG.wrongDays).toBe(7);
    expect(PROVISIONAL_REVIEW_INTERVAL_CONFIG.unratedDays).toBe(7);
    expect(reviewIntervalDays({ metacognition: 'correct', subjectWeight: 3 })).toBe(25);
    expect(reviewIntervalDays({ metacognition: 'guessed', subjectWeight: 3 })).toBe(7);
    expect(reviewIntervalDays({ metacognition: 'wrong', subjectWeight: 3 })).toBe(7);
    expect(reviewIntervalDays({ metacognition: null, subjectWeight: 3 })).toBe(7);
  });

  it('supports a future growing ladder for consecutive correct answers', () => {
    const config: ReviewIntervalConfig = {
      ...PROVISIONAL_REVIEW_INTERVAL_CONFIG,
      correctStreakLadderDays: [30, 45, 60],
    };
    expect(
      reviewIntervalDays({
        metacognition: 'correct',
        subjectWeight: 3,
        consecutiveCorrectAnswers: 1,
        config,
      }),
    ).toBe(30);
    expect(
      reviewIntervalDays({
        metacognition: 'correct',
        subjectWeight: 3,
        consecutiveCorrectAnswers: 2,
        config,
      }),
    ).toBe(45);
    expect(
      reviewIntervalDays({
        metacognition: 'correct',
        subjectWeight: 3,
        consecutiveCorrectAnswers: 8,
        config,
      }),
    ).toBe(60);
  });
});
