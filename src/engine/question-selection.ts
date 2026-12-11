export type QuestionSelectionMode = 'new_only' | 'new_and_review' | 'review_only';
export type QuestionOrderMode = 'random' | 'sequential';
export type GuidedSubjectKind = 'new' | 'review';

export interface QuestionCandidate {
  id: string;
  subjectId: string;
  status: 'valid' | 'annulled' | 'outdated' | 'problematic';
  year: number | null;
}

export type Metacognition = 'wrong' | 'correct' | 'guessed';
export type StoredMetacognition =
  | Metacognition
  | 'confident_correct'
  | 'lucky_correct'
  | 'concept_error'
  | 'distraction_error';

export function normalizeMetacognition(
  metacognition: StoredMetacognition | null,
): Metacognition | null {
  if (metacognition === null) return null;
  if (metacognition === 'confident_correct') return 'correct';
  if (metacognition === 'lucky_correct') return 'guessed';
  if (metacognition === 'concept_error' || metacognition === 'distraction_error') {
    return 'wrong';
  }
  return metacognition;
}

export interface QuestionAttemptHistory {
  questionId: string;
  correct: boolean;
  metacognition: StoredMetacognition | null;
  logicalDay: string;
  nextReviewDay: string | null;
  createdAt: string;
}

export interface SubjectQuestionAvailability {
  subjectId: string;
  totalQuestions: number;
  newQuestions: number;
  reviewQuestions: number;
  dueReviewQuestions: number;
}

export interface GuidedDaySubject {
  subjectId: string;
  subjectName: string;
  kind: GuidedSubjectKind;
  requestedQuestions: number;
}

export interface GuidedDayAllocation extends GuidedDaySubject {
  targetQuestions: number;
  selectedQuestions: number;
  selectedQuestionIds: string[];
  missing: boolean;
  shortageQuestions: number;
}

export interface GuidedDaySelection {
  questionIds: string[];
  allocations: GuidedDayAllocation[];
  missingSubjects: GuidedDayAllocation[];
  shortageSubjects: GuidedDayAllocation[];
  newQuestions: number;
  reviewQuestions: number;
  targetQuestions: number;
}

export function latestAttemptByQuestion(
  attempts: QuestionAttemptHistory[],
): Map<string, QuestionAttemptHistory> {
  const latest = new Map<string, QuestionAttemptHistory>();
  for (const attempt of attempts) {
    const current = latest.get(attempt.questionId);
    if (!current || attempt.createdAt >= current.createdAt) {
      latest.set(attempt.questionId, attempt);
    }
  }
  return latest;
}

function isDue(attempt: QuestionAttemptHistory, logicalDay: string): boolean {
  return attempt.nextReviewDay === null || attempt.nextReviewDay <= logicalDay;
}

function isNotConfident(attempt: QuestionAttemptHistory): boolean {
  return !attempt.correct || normalizeMetacognition(attempt.metacognition) !== 'correct';
}

export function subjectQuestionAvailability(
  candidates: QuestionCandidate[],
  attempts: QuestionAttemptHistory[],
  logicalDay: string,
): SubjectQuestionAvailability[] {
  const latest = latestAttemptByQuestion(attempts);
  const bySubject = new Map<string, SubjectQuestionAvailability>();
  for (const candidate of candidates) {
    const availability = bySubject.get(candidate.subjectId) ?? {
      subjectId: candidate.subjectId,
      totalQuestions: 0,
      newQuestions: 0,
      reviewQuestions: 0,
      dueReviewQuestions: 0,
    };
    availability.totalQuestions += 1;
    const attempt = latest.get(candidate.id);
    if (!attempt) {
      availability.newQuestions += 1;
    } else {
      availability.reviewQuestions += 1;
      if (isDue(attempt, logicalDay)) availability.dueReviewQuestions += 1;
    }
    bySubject.set(candidate.subjectId, availability);
  }
  return [...bySubject.values()].sort((left, right) =>
    left.subjectId.localeCompare(right.subjectId),
  );
}

export function availableQuestionsForMode(
  availability: Pick<
    SubjectQuestionAvailability,
    'totalQuestions' | 'newQuestions' | 'reviewQuestions'
  >,
  mode: QuestionSelectionMode,
): number {
  if (mode === 'new_only') return availability.newQuestions;
  if (mode === 'review_only') return availability.reviewQuestions;
  return availability.totalQuestions;
}

function compareText(left: string | null, right: string | null): number {
  if (left === right) return 0;
  if (left === null) return -1;
  if (right === null) return 1;
  return left.localeCompare(right);
}

function reviewTier(attempt: QuestionAttemptHistory, logicalDay: string): number {
  const due = isDue(attempt, logicalDay);
  const notConfident = isNotConfident(attempt);
  if (notConfident && due) return 0;
  if (notConfident) return 1;
  if (due) return 2;
  return 3;
}

export function rankReviewCandidates(
  candidates: QuestionCandidate[],
  attempts: QuestionAttemptHistory[],
  logicalDay: string,
): QuestionCandidate[] {
  const latest = latestAttemptByQuestion(attempts);
  const originalOrder = new Map(candidates.map((candidate, index) => [candidate.id, index]));
  return candidates
    .filter((candidate) => latest.has(candidate.id))
    .sort((left, right) => {
      const leftAttempt = latest.get(left.id)!;
      const rightAttempt = latest.get(right.id)!;
      const tierDifference =
        reviewTier(leftAttempt, logicalDay) - reviewTier(rightAttempt, logicalDay);
      if (tierDifference !== 0) return tierDifference;
      const reviewDayDifference = compareText(
        leftAttempt.nextReviewDay,
        rightAttempt.nextReviewDay,
      );
      if (reviewDayDifference !== 0) return reviewDayDifference;
      const logicalDayDifference = leftAttempt.logicalDay.localeCompare(
        rightAttempt.logicalDay,
      );
      if (logicalDayDifference !== 0) return logicalDayDifference;
      return (originalOrder.get(left.id) ?? 0) - (originalOrder.get(right.id) ?? 0);
    });
}

export function rankNewCandidates(
  candidates: QuestionCandidate[],
  attempts: QuestionAttemptHistory[],
): QuestionCandidate[] {
  const latest = latestAttemptByQuestion(attempts);
  const originalOrder = new Map(candidates.map((candidate, index) => [candidate.id, index]));
  return candidates
    .filter((candidate) => !latest.has(candidate.id))
    .sort((left, right) => {
      const leftYear = left.year ?? Number.NEGATIVE_INFINITY;
      const rightYear = right.year ?? Number.NEGATIVE_INFINITY;
      if (rightYear !== leftYear) return rightYear - leftYear;
      return (originalOrder.get(left.id) ?? 0) - (originalOrder.get(right.id) ?? 0);
    });
}

function allocateMixedQuantity(
  newAvailable: number,
  reviewAvailable: number,
  quantity: number,
): { newQuestions: number; reviewQuestions: number } {
  const totalAvailable = newAvailable + reviewAvailable;
  const boundedQuantity = Math.min(Math.max(0, quantity), totalAvailable);
  if (boundedQuantity === 0 || totalAvailable === 0) {
    return { newQuestions: 0, reviewQuestions: 0 };
  }
  if (newAvailable === 0) return { newQuestions: 0, reviewQuestions: boundedQuantity };
  if (reviewAvailable === 0) return { newQuestions: boundedQuantity, reviewQuestions: 0 };
  if (boundedQuantity === 1) {
    return reviewAvailable >= newAvailable
      ? { newQuestions: 0, reviewQuestions: 1 }
      : { newQuestions: 1, reviewQuestions: 0 };
  }

  const exactNew = (boundedQuantity * newAvailable) / totalAvailable;
  const exactReview = boundedQuantity - exactNew;
  let newQuestions = Math.floor(exactNew);
  let reviewQuestions = Math.floor(exactReview);
  newQuestions = Math.max(1, Math.min(newAvailable, newQuestions));
  reviewQuestions = Math.max(1, Math.min(reviewAvailable, reviewQuestions));

  while (newQuestions + reviewQuestions < boundedQuantity) {
    const newDeficit = exactNew - newQuestions;
    const reviewDeficit = exactReview - reviewQuestions;
    if (
      reviewDeficit >= newDeficit &&
      reviewQuestions < reviewAvailable
    ) {
      reviewQuestions += 1;
    } else if (newQuestions < newAvailable) {
      newQuestions += 1;
    } else {
      reviewQuestions += 1;
    }
  }
  while (newQuestions + reviewQuestions > boundedQuantity) {
    if (newQuestions > 1 && newQuestions - exactNew >= reviewQuestions - exactReview) {
      newQuestions -= 1;
    } else if (reviewQuestions > 1) {
      reviewQuestions -= 1;
    } else {
      newQuestions -= 1;
    }
  }
  return { newQuestions, reviewQuestions };
}

function interleaveCandidates(
  newCandidates: QuestionCandidate[],
  reviewCandidates: QuestionCandidate[],
): QuestionCandidate[] {
  const selected: QuestionCandidate[] = [];
  let newIndex = 0;
  let reviewIndex = 0;
  while (newIndex < newCandidates.length || reviewIndex < reviewCandidates.length) {
    const newRemaining = newCandidates.length - newIndex;
    const reviewRemaining = reviewCandidates.length - reviewIndex;
    const totalSelected = newCandidates.length + reviewCandidates.length;
    const expectedNew = totalSelected === 0 ? 0 : (selected.length * newCandidates.length) / totalSelected;
    if (
      newRemaining > 0 &&
      (reviewRemaining === 0 || newIndex <= expectedNew)
    ) {
      selected.push(newCandidates[newIndex]);
      newIndex += 1;
    } else {
      selected.push(reviewCandidates[reviewIndex]);
      reviewIndex += 1;
    }
  }
  return selected;
}

export function selectManualQuestionIds(input: {
  candidates: QuestionCandidate[];
  attempts: QuestionAttemptHistory[];
  mode: QuestionSelectionMode;
  quantity: number;
  logicalDay: string;
}): string[] {
  const newCandidates = rankNewCandidates(input.candidates, input.attempts);
  const reviewCandidates = rankReviewCandidates(
    input.candidates,
    input.attempts,
    input.logicalDay,
  );
  const quantity = Math.max(0, Math.floor(input.quantity));
  if (input.mode === 'new_only') {
    return newCandidates.slice(0, quantity).map((candidate) => candidate.id);
  }
  if (input.mode === 'review_only') {
    return reviewCandidates.slice(0, quantity).map((candidate) => candidate.id);
  }
  const allocation = allocateMixedQuantity(
    newCandidates.length,
    reviewCandidates.length,
    quantity,
  );
  return interleaveCandidates(
    newCandidates.slice(0, allocation.newQuestions),
    reviewCandidates.slice(0, allocation.reviewQuestions),
  ).map((candidate) => candidate.id);
}

function kindTargets(
  subjects: GuidedDaySubject[],
  dailyGoal: number,
): Map<GuidedSubjectKind, number> {
  const requested = new Map<GuidedSubjectKind, number>([
    ['new', 0],
    ['review', 0],
  ]);
  for (const subject of subjects) {
    requested.set(
      subject.kind,
      (requested.get(subject.kind) ?? 0) + Math.max(0, subject.requestedQuestions),
    );
  }
  const totalRequested = (requested.get('new') ?? 0) + (requested.get('review') ?? 0);
  const boundedGoal = Math.max(0, Math.floor(dailyGoal));
  if (totalRequested <= boundedGoal) return requested;
  if (boundedGoal === 0 || totalRequested === 0) {
    return new Map([
      ['new', 0],
      ['review', 0],
    ]);
  }
  const exactNew = (boundedGoal * (requested.get('new') ?? 0)) / totalRequested;
  const exactReview = boundedGoal - exactNew;
  let newTarget = Math.floor(exactNew);
  let reviewTarget = Math.floor(exactReview);
  while (newTarget + reviewTarget < boundedGoal) {
    if (
      exactReview - reviewTarget >= exactNew - newTarget &&
      reviewTarget < (requested.get('review') ?? 0)
    ) {
      reviewTarget += 1;
    } else if (newTarget < (requested.get('new') ?? 0)) {
      newTarget += 1;
    } else {
      reviewTarget += 1;
    }
  }
  return new Map([
    ['new', newTarget],
    ['review', reviewTarget],
  ]);
}

function balancedTargets(
  subjects: GuidedDaySubject[],
  kindTarget: number,
): Map<string, number> {
  const targets = new Map(subjects.map((subject) => [subject.subjectId, 0]));
  let remaining = kindTarget;
  while (remaining > 0) {
    let placed = false;
    for (const subject of subjects) {
      if (remaining === 0) break;
      const current = targets.get(subject.subjectId) ?? 0;
      if (current < Math.max(0, subject.requestedQuestions)) {
        targets.set(subject.subjectId, current + 1);
        remaining -= 1;
        placed = true;
      }
    }
    if (!placed) break;
  }
  return targets;
}

export function composeGuidedDaySelection(input: {
  logicalDay: string;
  dailyGoal: number;
  subjects: GuidedDaySubject[];
  candidates: QuestionCandidate[];
  attempts: QuestionAttemptHistory[];
}): GuidedDaySelection {
  const validCandidates = input.candidates.filter(
    (candidate) => candidate.status === 'valid',
  );
  const targetsByKind = kindTargets(input.subjects, input.dailyGoal);
  const allocations: GuidedDayAllocation[] = [];

  for (const kind of ['new', 'review'] as const) {
    const subjects = input.subjects.filter((subject) => subject.kind === kind);
    const kindTarget = targetsByKind.get(kind) ?? 0;
    const targets = balancedTargets(subjects, kindTarget);
    const pools = new Map<string, QuestionCandidate[]>();
    for (const subject of subjects) {
      const subjectCandidates = validCandidates.filter(
        (candidate) => candidate.subjectId === subject.subjectId,
      );
      const newCandidates = rankNewCandidates(subjectCandidates, input.attempts);
      const reviewCandidates = rankReviewCandidates(
        subjectCandidates,
        input.attempts,
        input.logicalDay,
      );
      pools.set(
        subject.subjectId,
        kind === 'review'
          ? [...reviewCandidates, ...newCandidates]
          : [...newCandidates, ...reviewCandidates],
      );
    }

    const selectedCounts = new Map<string, number>();
    let selectedTotal = 0;
    for (const subject of subjects) {
      const selected = Math.min(
        targets.get(subject.subjectId) ?? 0,
        pools.get(subject.subjectId)?.length ?? 0,
      );
      selectedCounts.set(subject.subjectId, selected);
      selectedTotal += selected;
    }

    let remaining = kindTarget - selectedTotal;
    while (remaining > 0) {
      let placed = false;
      for (const subject of subjects) {
        if (remaining === 0) break;
        const current = selectedCounts.get(subject.subjectId) ?? 0;
        if (current < (pools.get(subject.subjectId)?.length ?? 0)) {
          selectedCounts.set(subject.subjectId, current + 1);
          remaining -= 1;
          placed = true;
        }
      }
      if (!placed) break;
    }

    for (const subject of subjects) {
      const selectedQuestions = selectedCounts.get(subject.subjectId) ?? 0;
      const targetQuestions = targets.get(subject.subjectId) ?? 0;
      allocations.push({
        ...subject,
        targetQuestions,
        selectedQuestions,
        selectedQuestionIds: (pools.get(subject.subjectId) ?? [])
          .slice(0, selectedQuestions)
          .map((candidate) => candidate.id),
        missing: selectedQuestions === 0 && subject.requestedQuestions > 0,
        shortageQuestions: Math.max(0, targetQuestions - selectedQuestions),
      });
    }
  }

  const allocationBySubject = new Map(
    allocations.map((allocation) => [allocation.subjectId, allocation]),
  );
  const orderedAllocations = input.subjects
    .map((subject) => allocationBySubject.get(subject.subjectId))
    .filter((allocation): allocation is GuidedDayAllocation => allocation !== undefined);
  const questionIds = orderedAllocations.flatMap(
    (allocation) => allocation.selectedQuestionIds,
  );
  return {
    questionIds,
    allocations: orderedAllocations,
    missingSubjects: orderedAllocations.filter((allocation) => allocation.missing),
    shortageSubjects: orderedAllocations.filter(
      (allocation) => allocation.shortageQuestions > 0,
    ),
    newQuestions: orderedAllocations
      .filter((allocation) => allocation.kind === 'new')
      .reduce((sum, allocation) => sum + allocation.selectedQuestions, 0),
    reviewQuestions: orderedAllocations
      .filter((allocation) => allocation.kind === 'review')
      .reduce((sum, allocation) => sum + allocation.selectedQuestions, 0),
    targetQuestions:
      (targetsByKind.get('new') ?? 0) + (targetsByKind.get('review') ?? 0),
  };
}

export function orderSessionQuestionIds(input: {
  questionIds: string[];
  subjectIdByQuestionId: Map<string, string>;
  subjectOrder: string[];
  order: QuestionOrderMode;
  random?: () => number;
}): string[] {
  if (input.order === 'random') {
    const random = input.random ?? Math.random;
    const shuffled = [...input.questionIds];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1));
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    return shuffled;
  }
  const subjectRank = new Map(input.subjectOrder.map((subjectId, index) => [subjectId, index]));
  const firstSeenRank = new Map<string, number>();
  for (const questionId of input.questionIds) {
    const subjectId = input.subjectIdByQuestionId.get(questionId) ?? '';
    if (!firstSeenRank.has(subjectId)) {
      firstSeenRank.set(subjectId, firstSeenRank.size);
    }
  }
  const rankOf = (questionId: string): number => {
    const subjectId = input.subjectIdByQuestionId.get(questionId) ?? '';
    const explicit = subjectRank.get(subjectId);
    if (explicit !== undefined) return explicit;
    return input.subjectOrder.length + (firstSeenRank.get(subjectId) ?? 0);
  };
  return input.questionIds
    .map((questionId, index) => ({ questionId, index }))
    .sort((left, right) => rankOf(left.questionId) - rankOf(right.questionId) || left.index - right.index)
    .map((entry) => entry.questionId);
}
