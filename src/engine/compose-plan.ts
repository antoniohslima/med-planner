import type {
  AppliedConstraint,
  GeneratedPlan,
  PlanItem,
  PriorityFactors,
  Snapshot,
  SubjectId,
  SubjectSnapshot,
} from "./types";
import { calculatePriority, isMandatory } from "./calculate-priority";
import { calculateEffectiveAccuracy } from "./effective-accuracy";
import { ENGINE_VERSION } from "./version";
import { explainPlanItem } from "./plan-explanation";

/** A study block is five questions on one subject. */
export const BLOCK_SIZE = 5;
/** Mandatory subjects may take at most 40% of the day's blocks. */
export const MANDATORY_CAP_RATIO = 0.4;
/** At least 50% of the day's blocks must go to subjects not in focus. */
export const OUT_OF_FOCUS_FLOOR_RATIO = 0.5;
/** A plan should span at least four distinct subjects when feasible. */
export const MIN_DISTINCT_SUBJECTS = 4;

/** A subject enriched with everything the allocator and PlanItem need. */
type ScoredSubject = {
  subject: SubjectSnapshot;
  subjectId: SubjectId;
  inFocus: boolean;
  mandatory: boolean;
  priority: number;
  factors: PriorityFactors;
  effectiveAccuracy: number;
  daysSinceReview: number;
};

/**
 * Deterministic ordering: highest priority first, ties broken by subject id.
 * Independent of the input array order, so the plan is a pure function of the
 * snapshot's contents rather than its ordering.
 */
function compareScored(a: ScoredSubject, b: ScoredSubject): number {
  if (b.priority !== a.priority) return b.priority - a.priority;
  if (a.subjectId < b.subjectId) return -1;
  if (a.subjectId > b.subjectId) return 1;
  return 0;
}

function scoreSubject(subject: SubjectSnapshot): ScoredSubject {
  const { priority, factors } = calculatePriority(subject);
  return {
    subject,
    subjectId: subject.subjectId,
    inFocus: subject.inFocus,
    mandatory: isMandatory(subject),
    priority,
    factors,
    effectiveAccuracy: calculateEffectiveAccuracy(
      subject.recentCorrect,
      subject.recentAttempted,
    ),
    daysSinceReview: subject.daysSinceReview,
  };
}

/**
 * Builds the materialized day plan for a snapshot under three constraints, in
 * strict precedence (highest first):
 *
 *   1. minimum_4_subjects     — never violable (needs >= 4 blocks and subjects)
 *   2. mandatory_cap_40       — mandatory subjects take at most 40% of blocks
 *   3. out_of_focus_floor_50  — >= 50% of blocks go to subjects not in focus
 *
 * The allocator fills one block at a time, always onto the highest-priority
 * subject that survives a set of forward-looking reservation guards. Because a
 * block is never placed where it would make a still-open higher-precedence
 * requirement infeasible, the invariants hold by construction — no repair pass.
 * Lower-precedence guards are relaxed (out-of-focus first, then the mandatory
 * cap) only when no candidate otherwise exists; the minimum-subjects guard is
 * never relaxed. Blocks concentrate on the top subject and only fragment onto
 * new subjects when the minimum-subjects guard forces it.
 *
 * Pure: same Snapshot -> same GeneratedPlan, always.
 */
export function composePlan(snapshot: Snapshot): GeneratedPlan {
  const totalBlocks = Math.ceil(snapshot.dailyGoal / BLOCK_SIZE);

  if (snapshot.subjects.length === 0 || totalBlocks <= 0) {
    return { engineVersion: ENGINE_VERSION, items: [], constraintsApplied: [] };
  }

  const ordered = snapshot.subjects.map(scoreSubject).sort(compareScored);

  const mandatoryCap = Math.floor(MANDATORY_CAP_RATIO * totalBlocks);
  const outOfFocusFloor = Math.ceil(OUT_OF_FOCUS_FLOOR_RATIO * totalBlocks);
  const minSubjects = Math.min(MIN_DISTINCT_SUBJECTS, ordered.length, totalBlocks);

  const allocation = new Map<SubjectId, number>();
  let mandatoryUsed = 0;
  let outOfFocusUsed = 0;

  // A constraint is recorded only when it was binding — when it actually
  // steered a block away from the naive top-priority choice.
  let minimumWasBinding = false;
  let mandatoryCapWasBinding = false;
  let outOfFocusFloorWasBinding = false;

  const isNew = (subject: ScoredSubject) => !allocation.has(subject.subjectId);
  const notCapped = (subject: ScoredSubject) =>
    !(subject.mandatory && mandatoryUsed >= mandatoryCap);
  const isOutOfFocus = (subject: ScoredSubject) => !subject.inFocus;

  for (let placed = 0; placed < totalBlocks; placed += 1) {
    const blocksAfter = totalBlocks - placed - 1;
    const distinctNeeded = Math.max(0, minSubjects - allocation.size);
    const outFocusNeeded = Math.max(0, outOfFocusFloor - outOfFocusUsed);

    // Forward reservations: if the remaining blocks are exactly enough to still
    // meet a floor, this block must be spent toward it.
    const requireNew = blocksAfter < distinctNeeded;
    const requireOutOfFocus = blocksAfter < outFocusNeeded;

    // Pick the highest-priority subject passing the selected guard combination.
    const pick = (useCap: boolean, useOutFocus: boolean, useNew: boolean) =>
      ordered.find(
        (subject) =>
          (!useNew || isNew(subject)) &&
          (!useCap || notCapped(subject)) &&
          (!useOutFocus || isOutOfFocus(subject)),
      );

    // Relax lowest-precedence guards first: out-of-focus reservation, then the
    // mandatory cap. The minimum-subjects (new) guard is never relaxed.
    const chosen =
      pick(true, requireOutOfFocus, requireNew) ??
      pick(true, false, requireNew) ??
      pick(false, false, requireNew) ??
      pick(false, false, false);

    // Unreachable while subjects exist, but keeps the type non-nullable.
    if (!chosen) break;

    // Binding detection: compare the actual choice against the choice we would
    // have made without each individual guard.
    if (requireNew) {
      const withoutNew = pick(true, requireOutOfFocus, false);
      if (withoutNew && !isNew(withoutNew) && isNew(chosen)) {
        minimumWasBinding = true;
      }
    }
    const withoutCap = pick(false, requireOutOfFocus, requireNew);
    if (
      withoutCap &&
      withoutCap.mandatory &&
      mandatoryUsed >= mandatoryCap &&
      chosen.subjectId !== withoutCap.subjectId
    ) {
      mandatoryCapWasBinding = true;
    }
    if (requireOutOfFocus) {
      const withoutOutFocus = pick(true, false, requireNew);
      if (withoutOutFocus && withoutOutFocus.inFocus && isOutOfFocus(chosen)) {
        outOfFocusFloorWasBinding = true;
      }
    }

    allocation.set(chosen.subjectId, (allocation.get(chosen.subjectId) ?? 0) + 1);
    if (chosen.mandatory) mandatoryUsed += 1;
    if (!chosen.inFocus) outOfFocusUsed += 1;
  }

  const items: PlanItem[] = ordered
    .filter((subject) => allocation.has(subject.subjectId))
    .map((subject) => {
      const explanation = explainPlanItem(subject.subject);
      return {
      subjectId: subject.subjectId,
      blocks: allocation.get(subject.subjectId)!,
      kind: explanation.kind,
      reason: explanation.reason,
      overdueDays: explanation.overdueDays,
      nextReviewInDays: explanation.nextReviewInDays,
      incidence: subject.subject.incidence,
      incidenceSource: subject.subject.incidenceSource,
      origin: subject.mandatory ? "mandatory" : "priority",
      priority: subject.priority,
      factors: subject.factors,
      effectiveAccuracy: subject.effectiveAccuracy,
      daysSinceReview: subject.daysSinceReview,
      };
    });

  const constraintsApplied: AppliedConstraint[] = [];
  if (minimumWasBinding) constraintsApplied.push("minimum_4_subjects");
  if (mandatoryCapWasBinding) constraintsApplied.push("mandatory_cap_40");
  if (outOfFocusFloorWasBinding) constraintsApplied.push("out_of_focus_floor_50");

  return { engineVersion: ENGINE_VERSION, items, constraintsApplied };
}
