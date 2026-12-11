import type { Metacognition } from './question-selection';
import type { SubjectSnapshot } from './types';

export interface ReviewIntervalConfig {
  correctDaysBySubjectWeight: Record<SubjectSnapshot['weight'], number>;
  maximumDaysBySubjectWeight: Record<SubjectSnapshot['weight'], number>;
  correctStreakLadderDays: readonly number[];
  guessedDays: number;
  wrongDays: number;
  unratedDays: number;
}

export const PROVISIONAL_REVIEW_INTERVAL_CONFIG: ReviewIntervalConfig = {
  correctDaysBySubjectWeight: {
    1: 45,
    2: 35,
    3: 25,
    4: 15,
    5: 10,
  },
  maximumDaysBySubjectWeight: {
    1: 90,
    2: 70,
    3: 50,
    4: 30,
    5: 20,
  },
  correctStreakLadderDays: [],
  guessedDays: 7,
  wrongDays: 7,
  unratedDays: 7,
};

export function reviewIntervalDays(input: {
  metacognition: Metacognition | null;
  subjectWeight: SubjectSnapshot['weight'];
  consecutiveCorrectAnswers?: number;
  config?: ReviewIntervalConfig;
}): number {
  const config = input.config ?? PROVISIONAL_REVIEW_INTERVAL_CONFIG;
  if (input.metacognition === 'correct') {
    if (config.correctStreakLadderDays.length > 0) {
      const streak = Math.max(1, Math.floor(input.consecutiveCorrectAnswers ?? 1));
      const ladderIndex = Math.min(streak - 1, config.correctStreakLadderDays.length - 1);
      return config.correctStreakLadderDays[ladderIndex];
    }
    return config.correctDaysBySubjectWeight[input.subjectWeight];
  }
  if (input.metacognition === 'guessed') return config.guessedDays;
  if (input.metacognition === 'wrong') return config.wrongDays;
  return config.unratedDays;
}
