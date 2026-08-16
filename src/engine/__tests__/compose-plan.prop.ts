import { expect } from "vitest";
import { test, fc } from "@fast-check/vitest";
import {
  composePlan,
  BLOCK_SIZE,
  MANDATORY_CAP_RATIO,
  OUT_OF_FOCUS_FLOOR_RATIO,
  MIN_DISTINCT_SUBJECTS,
} from "../compose-plan";
import { isMandatory } from "../calculate-priority";
import type { Snapshot, SubjectId, SubjectSnapshot } from "../types";

const subjectConfigArb = fc.integer({ min: 0, max: 40 }).chain((recentAttempted) =>
  fc.record({
    weight: fc.constantFrom<SubjectSnapshot["weight"]>(1, 2, 3, 4, 5),
    incidence: fc.constantFrom(1, 2, 3, 4),
    recentAttempted: fc.constant(recentAttempted),
    recentCorrect: fc.integer({ min: 0, max: recentAttempted }),
    daysSinceReview: fc.integer({ min: 0, max: 200 }),
    inFocus: fc.boolean(),
  }),
);

// dailyGoal is questions/day and a multiple of BLOCK_SIZE in real use, so goal in
// [20, 60] means 4-12 blocks and totalBlocks === dailyGoal / BLOCK_SIZE exactly.
const snapshotArb: fc.Arbitrary<Snapshot> = fc
  .record({
    configs: fc.array(subjectConfigArb, { minLength: 10, maxLength: 350 }),
    goalBlocks: fc.integer({ min: 4, max: 12 }),
  })
  .map(({ configs, goalBlocks }) => ({
    snapshotVersion: 1,
    logicalDay: "2026-08-11",
    dailyGoal: goalBlocks * BLOCK_SIZE,
    catalogVersion: 1,
    subjects: configs.map((config, index) => ({
      ...config,
      subjectId: `subject-${index}` as SubjectId,
    })),
  }));

const totalBlocksOf = (snapshot: Snapshot) => snapshot.dailyGoal / BLOCK_SIZE;
const sumBlocks = (blocks: number[]) => blocks.reduce((sum, n) => sum + n, 0);

test.prop([snapshotArb])("never schedules more than dailyGoal / 5 blocks", (snapshot) => {
  const plan = composePlan(snapshot);
  expect(sumBlocks(plan.items.map((item) => item.blocks))).toBeLessThanOrEqual(
    totalBlocksOf(snapshot),
  );
});

test.prop([snapshotArb])("spans at least min(4, activeSubjects) distinct subjects", (snapshot) => {
  const plan = composePlan(snapshot);
  const expected = Math.min(MIN_DISTINCT_SUBJECTS, snapshot.subjects.length);
  expect(plan.items.length).toBeGreaterThanOrEqual(expected);
  expect(plan.items.every((item) => item.blocks >= 1)).toBe(true);
});

test.prop([snapshotArb])(
  "keeps mandatory blocks within the 40% cap when non-mandatory subjects can absorb the rest",
  (snapshot) => {
    const plan = composePlan(snapshot);
    const totalBlocks = totalBlocksOf(snapshot);
    const cap = Math.floor(MANDATORY_CAP_RATIO * totalBlocks);
    const nonMandatoryCount = snapshot.subjects.filter((s) => !isMandatory(s)).length;
    const mandatoryBlocks = sumBlocks(
      plan.items.filter((item) => item.origin === "mandatory").map((item) => item.blocks),
    );

    if (nonMandatoryCount >= totalBlocks) {
      expect(mandatoryBlocks).toBeLessThanOrEqual(cap);
    }
  },
);

test.prop([snapshotArb])(
  "meets the 50% out-of-focus floor when enough out-of-focus subjects exist",
  (snapshot) => {
    const plan = composePlan(snapshot);
    const totalBlocks = totalBlocksOf(snapshot);
    const floor = Math.ceil(OUT_OF_FOCUS_FLOOR_RATIO * totalBlocks);
    const outOfFocusNonMandatoryCount = snapshot.subjects.filter(
      (s) => !s.inFocus && !isMandatory(s),
    ).length;

    const focusById = new Map(snapshot.subjects.map((s) => [s.subjectId, s.inFocus]));
    const outOfFocusBlocks = sumBlocks(
      plan.items
        .filter((item) => focusById.get(item.subjectId) === false)
        .map((item) => item.blocks),
    );

    if (outOfFocusNonMandatoryCount >= totalBlocks) {
      expect(outOfFocusBlocks).toBeGreaterThanOrEqual(floor);
    }
  },
);

test.prop([snapshotArb])("is deterministic — same snapshot yields the same plan", (snapshot) => {
  expect(composePlan(snapshot)).toStrictEqual(composePlan(snapshot));
});
