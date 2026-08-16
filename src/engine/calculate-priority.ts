import type { SubjectSnapshot, PriorityFactors } from "./types";
import { calculateEffectiveAccuracy } from "./effective-accuracy";

export const NEUTRAL_INCIDENCE = 2.5;
export const PERFECT_ACCURACY = 1;
export const FOCUS_BOOST_MULTIPLIER = 1.5;
export const NO_FOCUS_MULTIPLIER = 1.0;

export const TARGET_INTERVALS: Record<SubjectSnapshot["weight"], number> = {
  1: 45,
  2: 35,
  3: 25,
  4: 15,
  5: 10,
};

export const MAX_INTERVALS: Record<SubjectSnapshot["weight"], number> = {
  1: 90,
  2: 70,
  3: 50,
  4: 30,
  5: 20,
};

export function calculatePriority(
  subject: SubjectSnapshot,
): { priority: number; factors: PriorityFactors } {
  const importance = subject.incidence / NEUTRAL_INCIDENCE;
  const effectiveAccuracy = calculateEffectiveAccuracy(subject.recentCorrect, subject.recentAttempted);
  const deficit = PERFECT_ACCURACY - effectiveAccuracy;
  const urgency = subject.daysSinceReview / TARGET_INTERVALS[subject.weight];
  const focusBoost = subject.inFocus ? FOCUS_BOOST_MULTIPLIER : NO_FOCUS_MULTIPLIER;
  const priority = importance * deficit * urgency * focusBoost;

  return { priority, factors: { importance, deficit, urgency, focusBoost } };
}

export function isMandatory(subject: SubjectSnapshot): boolean {
  return subject.daysSinceReview > MAX_INTERVALS[subject.weight];
}
