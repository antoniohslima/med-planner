import { describe, expect, it } from "vitest";

import { composePlan } from "../compose-plan";
import { explainPlanItem, planItemKind } from "../plan-explanation";
import type { Snapshot, SubjectId, SubjectSnapshot } from "../types";

function makeSubject(
  id: string,
  overrides: Partial<SubjectSnapshot> = {},
): SubjectSnapshot {
  return {
    subjectId: id as SubjectId,
    weight: 3,
    incidence: 2.5,
    recentCorrect: 5,
    recentAttempted: 20,
    daysSinceReview: 10,
    inFocus: false,
    reviewCount: 2,
    questionsAttempted: 0,
    lastBlockCorrect: 4,
    ...overrides,
  };
}

describe("planItemKind", () => {
  it("treats never-studied subjects as new", () => {
    expect(planItemKind(makeSubject("a", { reviewCount: 0, questionsAttempted: 0 }))).toBe("new");
  });

  it("treats subjects answered in the question bank as review", () => {
    expect(planItemKind(makeSubject("a", { reviewCount: 0, questionsAttempted: 3 }))).toBe(
      "review",
    );
  });
});

describe("explainPlanItem", () => {
  it("explains new high-incidence subjects", () => {
    const explanation = explainPlanItem(
      makeSubject("a", { reviewCount: 0, questionsAttempted: 0, incidence: 4 }),
    );
    expect(explanation.kind).toBe("new");
    expect(explanation.reason).toBe("new_high_incidence");
  });

  it("explains overdue reviews with overdue days", () => {
    const explanation = explainPlanItem(
      makeSubject("a", { weight: 5, daysSinceReview: 30 }),
    );
    expect(explanation.reason).toBe("overdue_review");
    expect(explanation.overdueDays).toBe(20);
    expect(explanation.nextReviewInDays).toBe(10);
  });

  it("explains recent errors", () => {
    const explanation = explainPlanItem(
      makeSubject("a", { weight: 3, daysSinceReview: 5, lastBlockCorrect: 1 }),
    );
    expect(explanation.reason).toBe("recent_error");
  });

  it("explains due reviews", () => {
    const explanation = explainPlanItem(
      makeSubject("a", { weight: 3, daysSinceReview: 25, lastBlockCorrect: 5 }),
    );
    expect(explanation.reason).toBe("due_review");
  });
});

describe("composePlan new versus review split", () => {
  it("tags items and keeps the daily total within the goal", () => {
    const subjects = [
      makeSubject("new-1", { reviewCount: 0, questionsAttempted: 0, incidence: 4, daysSinceReview: 30 }),
      makeSubject("new-2", { reviewCount: 0, questionsAttempted: 0, incidence: 3, daysSinceReview: 20 }),
      makeSubject("review-1", { daysSinceReview: 40 }),
      makeSubject("review-2", { daysSinceReview: 35 }),
      makeSubject("review-3", { daysSinceReview: 30 }),
      makeSubject("review-4", { daysSinceReview: 28 }),
    ];
    const snapshot: Snapshot = {
      snapshotVersion: 4,
      logicalDay: "2026-12-11",
      dailyGoal: 30,
      catalogVersion: 1,
      subjects,
    };
    const plan = composePlan(snapshot);
    const totalQuestions = plan.items.reduce((sum, item) => sum + item.blocks * 5, 0);
    expect(totalQuestions).toBeLessThanOrEqual(30);
    expect(plan.items.every((item) => item.kind === "new" || item.kind === "review")).toBe(true);
    expect(plan.items.every((item) => item.reason.length > 0)).toBe(true);
    const newQuestions = plan.items
      .filter((item) => item.kind === "new")
      .reduce((sum, item) => sum + item.blocks * 5, 0);
    const reviewQuestions = totalQuestions - newQuestions;
    expect(newQuestions + reviewQuestions).toBe(totalQuestions);
  });
});
