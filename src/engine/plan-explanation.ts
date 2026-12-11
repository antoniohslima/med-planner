import { MAX_INTERVALS, TARGET_INTERVALS } from "./calculate-priority";
import type { PlanItemKind, SubjectSnapshot } from "./types";

export type PlanReason =
  | "new_high_incidence"
  | "new_subject"
  | "overdue_review"
  | "due_review"
  | "recent_error"
  | "low_accuracy"
  | "scheduled_review";

export interface PlanExplanation {
  kind: PlanItemKind;
  reason: PlanReason;
  overdueDays: number;
  nextReviewInDays: number;
}

export function planItemKind(subject: SubjectSnapshot): PlanItemKind {
  const studied =
    (subject.reviewCount ?? 0) > 0 || (subject.questionsAttempted ?? 0) > 0;
  return studied ? "review" : "new";
}

export function explainPlanItem(subject: SubjectSnapshot): PlanExplanation {
  const kind = planItemKind(subject);
  const targetInterval = TARGET_INTERVALS[subject.weight];
  const maxInterval = MAX_INTERVALS[subject.weight];
  const overdueDays = Math.max(0, subject.daysSinceReview - targetInterval);
  const nextReviewInDays = targetInterval;

  if (kind === "new") {
    return {
      kind,
      reason: subject.incidence >= 3 ? "new_high_incidence" : "new_subject",
      overdueDays: 0,
      nextReviewInDays,
    };
  }
  if (subject.daysSinceReview > maxInterval) {
    return { kind, reason: "overdue_review", overdueDays, nextReviewInDays };
  }
  if (
    subject.lastBlockCorrect !== null &&
    subject.lastBlockCorrect !== undefined &&
    subject.lastBlockCorrect <= 2
  ) {
    return { kind, reason: "recent_error", overdueDays, nextReviewInDays };
  }
  if (subject.daysSinceReview >= targetInterval) {
    return { kind, reason: "due_review", overdueDays, nextReviewInDays };
  }
  const attempted = subject.recentAttempted;
  if (attempted > 0 && subject.recentCorrect / attempted < 0.6) {
    return { kind, reason: "low_accuracy", overdueDays, nextReviewInDays };
  }
  return { kind, reason: "scheduled_review", overdueDays, nextReviewInDays };
}
