import { describe, it, expect } from "vitest";
import {
  calculatePriority,
  isMandatory,
  TARGET_INTERVALS,
} from "../calculate-priority";
import { calculateEffectiveAccuracy, PRIOR_RATE } from "../effective-accuracy";
import type { SubjectId, SubjectSnapshot } from "../types";

function makeSubject(overrides: Partial<SubjectSnapshot> = {}): SubjectSnapshot {
  return {
    subjectId: "subject-1" as SubjectId,
    weight: 3,
    incidence: 2.5,
    recentCorrect: 0,
    recentAttempted: 0,
    daysSinceReview: 0,
    inFocus: false,
    ...overrides,
  };
}

describe("calculatePriority", () => {
  it("lets the prior dominate a new subject with no history", () => {
    const subject = makeSubject({ recentCorrect: 0, recentAttempted: 0, daysSinceReview: 10 });

    const effectiveAccuracy = calculateEffectiveAccuracy(
      subject.recentCorrect,
      subject.recentAttempted,
    );
    const { factors } = calculatePriority(subject);

    expect(effectiveAccuracy).toBeCloseTo(0.6, 10);
    expect(factors.deficit).toBeCloseTo(0.4, 10);
  });

  it("gives the prior minimal effect for a subject with a long review history", () => {
    const subject = makeSubject({ recentCorrect: 18, recentAttempted: 20 });

    const effectiveAccuracy = calculateEffectiveAccuracy(
      subject.recentCorrect,
      subject.recentAttempted,
    );
    const rawAccuracy = subject.recentCorrect / subject.recentAttempted;

    expect(effectiveAccuracy).toBeCloseTo(0.85, 10);
    expect(Math.abs(effectiveAccuracy - rawAccuracy)).toBeLessThan(
      Math.abs(effectiveAccuracy - PRIOR_RATE),
    );
  });

  it("scales importance with incidence, 4x for incidence 4 vs incidence 1", () => {
    // Equal weight keeps urgency identical, isolating the incidence-driven importance.
    const shared = { weight: 3 as const, recentCorrect: 5, recentAttempted: 20, inFocus: false };

    const lowIncidence = makeSubject({
      ...shared,
      incidence: 1,
      daysSinceReview: TARGET_INTERVALS[3],
    });
    const highIncidence = makeSubject({
      ...shared,
      incidence: 4,
      daysSinceReview: TARGET_INTERVALS[3],
    });

    const low = calculatePriority(lowIncidence);
    const high = calculatePriority(highIncidence);

    expect(low.factors.urgency).toBeCloseTo(1, 10);
    expect(high.factors.urgency).toBeCloseTo(1, 10);
    expect(high.priority / low.priority).toBeCloseTo(4, 10);
  });

  it("ranks a higher-incidence subject above an equal-weight lower-incidence one", () => {
    const shared = { weight: 3 as const, recentCorrect: 5, recentAttempted: 20, daysSinceReview: 20 };

    const rare = calculatePriority(makeSubject({ ...shared, incidence: 1 }));
    const frequent = calculatePriority(makeSubject({ ...shared, incidence: 4 }));

    expect(frequent.priority).toBeGreaterThan(rare.priority);
  });

  it("applies the focusBoost multiplier to the final priority", () => {
    const base = { weight: 4, recentCorrect: 6, recentAttempted: 20, daysSinceReview: 12 } as const;

    const outOfFocus = calculatePriority(makeSubject({ ...base, inFocus: false }));
    const inFocus = calculatePriority(makeSubject({ ...base, inFocus: true }));

    expect(outOfFocus.factors.focusBoost).toBe(1.0);
    expect(inFocus.factors.focusBoost).toBe(1.5);
    expect(inFocus.priority / outOfFocus.priority).toBeCloseTo(1.5, 10);
  });
});

describe("isMandatory", () => {
  it("is true once a subject is overdue past its maximum interval", () => {
    expect(isMandatory(makeSubject({ weight: 3, daysSinceReview: 51 }))).toBe(true);
  });

  it("is false while a subject is still within its maximum interval", () => {
    expect(isMandatory(makeSubject({ weight: 3, daysSinceReview: 50 }))).toBe(false);
  });
});
