import { describe, it, expect } from "vitest";
import { composePlan, BLOCK_SIZE } from "../compose-plan";
import { ENGINE_VERSION } from "../version";
import type { GeneratedPlan, Snapshot, SubjectId, SubjectSnapshot } from "../types";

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
    ...overrides,
  };
}

function makeSnapshot(
  subjects: SubjectSnapshot[],
  dailyGoal: number,
): Snapshot {
  return {
    snapshotVersion: 1,
    logicalDay: "2026-08-11",
    dailyGoal,
    catalogVersion: 1,
    subjects,
  };
}

const totalBlocks = (plan: GeneratedPlan) =>
  plan.items.reduce((sum, item) => sum + item.blocks, 0);

const mandatoryBlocks = (plan: GeneratedPlan) =>
  plan.items
    .filter((item) => item.origin === "mandatory")
    .reduce((sum, item) => sum + item.blocks, 0);

function outOfFocusBlocks(plan: GeneratedPlan, snapshot: Snapshot): number {
  const focusById = new Map(snapshot.subjects.map((s) => [s.subjectId, s.inFocus]));
  return plan.items
    .filter((item) => focusById.get(item.subjectId) === false)
    .reduce((sum, item) => sum + item.blocks, 0);
}

/** Distinct out-of-focus, non-mandatory subjects with descending priority. */
function normalSubjects(count: number): SubjectSnapshot[] {
  return Array.from({ length: count }, (_, i) =>
    makeSubject(`normal-${String(i).padStart(2, "0")}`, {
      weight: 3,
      daysSinceReview: 20 - i, // distinct priorities, all well within max interval
      inFocus: false,
    }),
  );
}

/** Heavily overdue, high-weight subjects — mandatory and high priority. */
function mandatorySubjects(count: number): SubjectSnapshot[] {
  return Array.from({ length: count }, (_, i) =>
    makeSubject(`mandatory-${String(i).padStart(2, "0")}`, {
      weight: 5,
      recentCorrect: 2,
      recentAttempted: 20,
      daysSinceReview: 100 - i, // > max interval (20) for weight 5 => mandatory
      inFocus: false,
    }),
  );
}

describe("composePlan", () => {
  it("fills the tightest case (dailyGoal 20 = 4 blocks) with 4 distinct single blocks", () => {
    const snapshot = makeSnapshot(normalSubjects(6), 20);

    const plan = composePlan(snapshot);

    expect(totalBlocks(plan)).toBe(20 / BLOCK_SIZE);
    expect(plan.items).toHaveLength(4);
    expect(plan.items.every((item) => item.blocks === 1)).toBe(true);
  });

  it("fills the relaxed case (dailyGoal 60 = 12 blocks) meeting distinct and out-of-focus floors", () => {
    const snapshot = makeSnapshot(normalSubjects(10), 60);

    const plan = composePlan(snapshot);

    expect(totalBlocks(plan)).toBe(60 / BLOCK_SIZE);
    expect(plan.items.length).toBeGreaterThanOrEqual(4);
    expect(mandatoryBlocks(plan)).toBeLessThanOrEqual(Math.floor(0.4 * 12));
    expect(outOfFocusBlocks(plan, snapshot)).toBeGreaterThanOrEqual(Math.ceil(0.5 * 12));
  });

  it("caps mandatory subjects at 40% of blocks and records the constraint", () => {
    const subjects = [...mandatorySubjects(8), ...normalSubjects(6)];
    const snapshot = makeSnapshot(subjects, 60);

    const plan = composePlan(snapshot);

    expect(totalBlocks(plan)).toBe(12);
    expect(mandatoryBlocks(plan)).toBeLessThanOrEqual(Math.floor(0.4 * 12));
    expect(plan.constraintsApplied).toContain("mandatory_cap_40");
  });

  it("degrades gracefully when every subject is in focus (out-of-focus floor impossible)", () => {
    const subjects = normalSubjects(6).map((s) => ({ ...s, inFocus: true }));
    const snapshot = makeSnapshot(subjects, 60);

    const plan = composePlan(snapshot);

    expect(totalBlocks(plan)).toBe(12);
    expect(plan.items.length).toBeGreaterThanOrEqual(4);
    expect(outOfFocusBlocks(plan, snapshot)).toBe(0);
    expect(plan.constraintsApplied).not.toContain("out_of_focus_floor_50");
  });

  it("degrades the minimum-subjects target when fewer than 4 subjects are active", () => {
    const snapshot = makeSnapshot(normalSubjects(2), 60);

    const plan = composePlan(snapshot);

    expect(totalBlocks(plan)).toBe(12);
    expect(plan.items).toHaveLength(2);
  });

  it("returns an empty plan for an empty snapshot", () => {
    const plan = composePlan(makeSnapshot([], 60));

    expect(plan.items).toEqual([]);
    expect(plan.constraintsApplied).toEqual([]);
    expect(plan.engineVersion).toBe(ENGINE_VERSION);
  });

  it("is deterministic regardless of subject input order", () => {
    const subjects = [...mandatorySubjects(4), ...normalSubjects(8)];
    const forward = composePlan(makeSnapshot(subjects, 60));
    const reversed = composePlan(makeSnapshot([...subjects].reverse(), 60));

    expect(reversed).toEqual(forward);
  });
});
