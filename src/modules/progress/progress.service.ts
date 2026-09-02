import { BLOCK_SIZE } from '@/engine/compose-plan';
import { MAX_INTERVALS, TARGET_INTERVALS } from '@/engine/calculate-priority';
import { calculateEffectiveAccuracy } from '@/engine/effective-accuracy';
import type { SubjectSnapshot } from '@/engine/types';
import { differenceInDays, toLogicalDay } from '@/shared/logical-clock';

import type { AccountService } from '@/modules/account/account.service';
import type { ActiveSetService } from '@/modules/active-set/active-set.service';
import type { CatalogService } from '@/modules/catalog/catalog.service';
import { customSubjectsToActive } from '@/modules/custom-subject/custom-subject.mapper';
import type { CustomSubjectRepository } from '@/modules/custom-subject/custom-subject.repository';
import type { SubjectProgressService } from '@/modules/subject-progress/subject-progress.service';

export type ReviewStatus = 'onTrack' | 'overdue' | 'mandatory';

export interface SubjectProgressView {
  subjectId: string;
  name: string;
  weight: number;
  incidence: number;
  /** Breadcrumb of ancestor names (closest first), excluding the great area. */
  path: string;
  effectiveAccuracy: number;
  reviewCount: number;
  lastReviewDay: string | null;
  daysSinceReview: number | null;
  reviewStatus: ReviewStatus;
  alert: boolean;
}

export interface AreaProgressView {
  areaId: string;
  name: string;
  /** Root (great area) name — e.g. "Pediatria", "Clínica Médica". */
  rootName: string;
  effectiveAccuracy: number;
  subjectCount: number;
  reviewedCount: number;
  subjects: SubjectProgressView[];
}

export interface ProgressOverview {
  areas: AreaProgressView[];
  totalActiveSubjects: number;
  dailyGoalBlocks: number;
  estimatedCycleDays: number;
  alerts: string[];
}

export interface ProgressServiceDeps {
  account: AccountService;
  catalog: CatalogService;
  activeSet: ActiveSetService;
  subjectProgress: SubjectProgressService;
  customSubjects: CustomSubjectRepository;
  now: () => Date;
}

export interface ProgressService {
  getProgressOverview(userId: string): Promise<ProgressOverview>;
}

const clampWeight = (weight: number): SubjectSnapshot['weight'] =>
  Math.min(5, Math.max(1, Math.round(weight))) as SubjectSnapshot['weight'];

function statusFor(weight: SubjectSnapshot['weight'], daysSinceReview: number | null): ReviewStatus {
  if (daysSinceReview === null) return 'onTrack';
  if (daysSinceReview > MAX_INTERVALS[weight]) return 'mandatory';
  if (daysSinceReview > TARGET_INTERVALS[weight]) return 'overdue';
  return 'onTrack';
}

/** The level-2 node (area) that a subject belongs to. */
function areaIdOf(subjectId: string, ancestorIds: string[]): string {
  // ancestorIds is [parent, grandparent, …, root]; the area is the node just
  // below the root, i.e. the second-to-last ancestor.
  if (ancestorIds.length >= 2) return ancestorIds[ancestorIds.length - 2];
  return ancestorIds[0] ?? subjectId;
}

/** The root (great area) id that a subject belongs to. */
function rootIdOf(subjectId: string, ancestorIds: string[]): string {
  return ancestorIds[ancestorIds.length - 1] ?? subjectId;
}

export function createProgressService(deps: ProgressServiceDeps): ProgressService {
  return {
    async getProgressOverview(userId) {
      const preferences = await deps.account.getEffectivePreferences(userId);
      const today = toLogicalDay(deps.now(), preferences.timezone);
      const dailyGoalBlocks = Math.max(1, Math.round(preferences.dailyGoal / BLOCK_SIZE));

      const version = await deps.catalog.getCurrentVersion();
      const emptyOverview: ProgressOverview = {
        areas: [],
        totalActiveSubjects: 0,
        dailyGoalBlocks,
        estimatedCycleDays: 0,
        alerts: [],
      };
      if (version === null) return emptyOverview;

      const [catalogSubjects, labels, activeEntries, ancestorMap, customRows] = await Promise.all([
        deps.catalog.getActiveSubjects(version),
        deps.catalog.getNodeLabels(version),
        deps.activeSet.listActive(userId),
        deps.catalog.getAncestorMap(version),
        deps.customSubjects.list(userId),
      ]);
      const catalogById = new Map(catalogSubjects.map((subject) => [subject.subjectId, subject]));
      for (const custom of customSubjectsToActive(customRows, ancestorMap)) {
        catalogById.set(custom.subjectId, custom);
        labels.set(custom.subjectId, custom.name);
      }

      const activeSubjectIds = activeEntries
        .map((entry) => entry.subjectId)
        .filter((id) => catalogById.has(id));
      if (activeSubjectIds.length === 0) return emptyOverview;

      const progressRows = await deps.subjectProgress.getForSubjects(userId, activeSubjectIds);
      const progressById = new Map(progressRows.map((row) => [row.subjectId, row]));
      const entryById = new Map(activeEntries.map((entry) => [entry.subjectId, entry]));

      const alerts: string[] = [];
      const areaAccumulator = new Map<
        string,
        { rootId: string; subjects: SubjectProgressView[]; correct: number; attempted: number }
      >();

      for (const subjectId of activeSubjectIds) {
        const catalogSubject = catalogById.get(subjectId)!;
        const weight = clampWeight(catalogSubject.weight);
        const progress = progressById.get(subjectId);
        const recentScores = progress?.recentScores ?? [];
        const recentCorrect = recentScores.reduce((sum, score) => sum + score, 0);
        const recentAttempted = recentScores.length * BLOCK_SIZE;
        const effectiveAccuracy = calculateEffectiveAccuracy(recentCorrect, recentAttempted);

        const lastReviewDay = progress?.lastReviewDay ?? null;
        const referenceDay = lastReviewDay ?? entryById.get(subjectId)?.entryDay ?? null;
        const daysSinceReview =
          referenceDay === null ? null : Math.max(0, differenceInDays(referenceDay, today));
        const reviewStatus = statusFor(weight, daysSinceReview);
        const alert = weight === 1 && daysSinceReview !== null && daysSinceReview > MAX_INTERVALS[1];

        // Breadcrumb: ancestors are [parent, …, root]; drop the great area (last)
        // so the row shows just the sub-path under it — e.g. "Cardiologia · Ritmo".
        const ancestorNames = catalogSubject.ancestorIds
          .slice(0, -1)
          .map((id) => labels.get(id) ?? id)
          .filter((name) => name.length > 0);
        const path = ancestorNames.join(' · ');

        const view: SubjectProgressView = {
          subjectId,
          name: catalogSubject.name,
          weight,
          incidence: catalogSubject.incidence,
          path,
          effectiveAccuracy,
          reviewCount: progress?.reviewCount ?? 0,
          lastReviewDay,
          daysSinceReview,
          reviewStatus,
          alert,
        };

        if (alert) {
          alerts.push(
            `${catalogSubject.name} (low priority) has not been reviewed in ${daysSinceReview} days.`,
          );
        }

        const areaId = areaIdOf(subjectId, catalogSubject.ancestorIds);
        const rootId = rootIdOf(subjectId, catalogSubject.ancestorIds);
        const bucket = areaAccumulator.get(areaId) ?? {
          rootId,
          subjects: [],
          correct: 0,
          attempted: 0,
        };
        bucket.subjects.push(view);
        bucket.correct += recentCorrect;
        bucket.attempted += recentAttempted;
        areaAccumulator.set(areaId, bucket);
      }

      const areas: AreaProgressView[] = [...areaAccumulator.entries()]
        .map(([areaId, bucket]) => ({
          areaId,
          name: labels.get(areaId) ?? areaId,
          rootName: labels.get(bucket.rootId) ?? bucket.rootId,
          effectiveAccuracy: calculateEffectiveAccuracy(bucket.correct, bucket.attempted),
          subjectCount: bucket.subjects.length,
          reviewedCount: bucket.subjects.filter((subject) => subject.reviewCount > 0).length,
          subjects: bucket.subjects.sort((a, b) => a.name.localeCompare(b.name)),
        }))
        .sort((a, b) => a.rootName.localeCompare(b.rootName) || a.name.localeCompare(b.name));

      const totalActiveSubjects = activeSubjectIds.length;
      const estimatedCycleDays = Math.ceil(totalActiveSubjects / dailyGoalBlocks);

      return { areas, totalActiveSubjects, dailyGoalBlocks, estimatedCycleDays, alerts };
    },
  };
}
