declare const subjectIdBrand: unique symbol;

export type SubjectId = string & { readonly [subjectIdBrand]: true };

export type SubjectSnapshot = {
  subjectId: SubjectId;
  weight: 1 | 2 | 3 | 4 | 5;
  incidence: number;
  incidenceSource?: 'board' | 'general';
  recentCorrect: number;
  recentAttempted: number;
  daysSinceReview: number;
  inFocus: boolean;
  reviewCount?: number;
  questionsAttempted?: number;
  lastBlockCorrect?: number | null;
};

export type PlanItemKind = "new" | "review";

export type Snapshot = {
  snapshotVersion: number;
  logicalDay: string;
  dailyGoal: number;
  catalogVersion: number;
  subjects: SubjectSnapshot[];
};

export type PriorityFactors = {
  importance: number;
  deficit: number;
  urgency: number;
  focusBoost: number;
};

export type PlanItem = {
  subjectId: SubjectId;
  blocks: number;
  kind: PlanItemKind;
  reason: string;
  overdueDays: number;
  nextReviewInDays: number;
  incidence: number;
  incidenceSource?: 'board' | 'general';
  origin: "priority" | "mandatory";
  priority: number;
  factors: PriorityFactors;
  effectiveAccuracy: number;
  daysSinceReview: number;
};

export type AppliedConstraint =
  | "mandatory_cap_40"
  | "out_of_focus_floor_50"
  | "minimum_4_subjects";

export type GeneratedPlan = {
  engineVersion: string;
  items: PlanItem[];
  constraintsApplied: AppliedConstraint[];
};
