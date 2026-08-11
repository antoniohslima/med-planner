export const PRIOR_RATE = 0.6;
export const PRIOR_WEIGHT = 4;
export const RECENT_WINDOW_BLOCKS = 4;
export const RECENT_WINDOW_QUESTIONS = 20;

export function calculateEffectiveAccuracy(
  recentCorrect: number,
  recentAttempted: number,
): number {
  return (recentCorrect + PRIOR_RATE * PRIOR_WEIGHT) / (recentAttempted + PRIOR_WEIGHT);
}
