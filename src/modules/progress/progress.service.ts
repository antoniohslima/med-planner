import { BLOCK_SIZE } from '@/engine/compose-plan';
import { PROVISIONAL_REVIEW_INTERVAL_CONFIG } from '@/engine/review-intervals';
import {
  buildAreaQuestionProgress,
  type QuestionBankProgress,
} from '@/engine/area-question-progress';
import { calculateEffectiveAccuracy } from '@/engine/effective-accuracy';
import type { SubjectSnapshot } from '@/engine/types';
import { resolveEffectiveIncidence } from '@/lib/board-incidence';
import { differenceInDays, toLogicalDay } from '@/shared/logical-clock';

import type { AccountService } from '@/modules/account/account.service';
import type { ActiveSetService } from '@/modules/active-set/active-set.service';
import type { CatalogService } from '@/modules/catalog/catalog.service';
import { customSubjectsToActive } from '@/modules/custom-subject/custom-subject.mapper';
import type { CustomSubjectRepository } from '@/modules/custom-subject/custom-subject.repository';
import type { GoalService } from '@/modules/goal/goal.service';
import type { QuestionBankService } from '@/modules/question-bank/question-bank.service';
import type { SubjectProgressService } from '@/modules/subject-progress/subject-progress.service';

export type ReviewStatus = 'new' | 'onTrack' | 'overdue' | 'mandatory';

export interface SubjectProgressView {
  subjectId: string;
  name: string;
  weight: number;
  incidence: number;
  incidenceSource: 'board' | 'general';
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

export interface CoverageView {
  highIncidenceTotal: number;
  highIncidenceStudied: number;
  percent: number;
  examDate: string | null;
  daysToExam: number | null;
}

export interface ProgressOverview {
  areas: AreaProgressView[];
  questionBank: QuestionBankProgress;
  totalActiveSubjects: number;
  dailyGoalBlocks: number;
  estimatedCycleDays: number;
  alerts: string[];
  coverage: CoverageView;
}

export interface ProgressServiceDeps {
  account: AccountService;
  catalog: CatalogService;
  activeSet: ActiveSetService;
  subjectProgress: SubjectProgressService;
  customSubjects: CustomSubjectRepository;
  goal: GoalService;
  questionBank: Pick<QuestionBankService, 'listSubjectQuestionCounts'>;
  now: () => Date;
}

export interface ProgressService {
  getProgressOverview(userId: string): Promise<ProgressOverview>;
}

const clampWeight = (weight: number): SubjectSnapshot['weight'] =>
  Math.min(5, Math.max(1, Math.round(weight))) as SubjectSnapshot['weight'];

function statusFor(weight: SubjectSnapshot['weight'], daysSinceReview: number | null): ReviewStatus {
  if (daysSinceReview === null) return 'onTrack';
  if (daysSinceReview > PROVISIONAL_REVIEW_INTERVAL_CONFIG.maximumDaysBySubjectWeight[weight]) return 'mandatory';
  if (daysSinceReview > PROVISIONAL_REVIEW_INTERVAL_CONFIG.correctDaysBySubjectWeight[weight]) return 'overdue';
  return 'onTrack';
}

/** The root (grande área) id that a subject belongs to. */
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
        questionBank: {
          areas: [],
          doneQuestions: 0,
          totalQuestions: 0,
          remainingQuestions: 0,
          percent: 0,
        },
        totalActiveSubjects: 0,
        dailyGoalBlocks,
        estimatedCycleDays: 0,
        alerts: [],
        coverage: {
          highIncidenceTotal: 0,
          highIncidenceStudied: 0,
          percent: 0,
          examDate: null,
          daysToExam: null,
        },
      };
      if (version === null) return emptyOverview;

      const [
        catalogSubjects,
        labels,
        activeEntries,
        ancestorMap,
        customRows,
        studyGoal,
        subjectQuestionCounts,
      ] = await Promise.all([
        deps.catalog.getActiveSubjects(version),
        deps.catalog.getNodeLabels(version),
        deps.activeSet.listActive(userId),
        deps.catalog.getAncestorMap(version),
        deps.customSubjects.list(userId),
        deps.goal.getGoal(userId),
        deps.questionBank.listSubjectQuestionCounts(userId),
      ]);
      const goalBoards = studyGoal?.configured ? studyGoal.boards : [];
      const rootAreas = [...ancestorMap.entries()]
        .filter(([, ancestors]) => ancestors.length === 0)
        .map(([areaId]) => ({ areaId, name: labels.get(areaId) ?? areaId }))
        .sort((a, b) => a.name.localeCompare(b.name));
      const rootIdBySubjectId = new Map(
        [...ancestorMap.entries()].map(([subjectId, ancestors]) => [
          subjectId,
          rootIdOf(subjectId, ancestors),
        ]),
      );
      const questionBank = buildAreaQuestionProgress({
        areas: rootAreas,
        rootIdBySubjectId,
        countsBySubject: subjectQuestionCounts,
      });
      const catalogById = new Map(catalogSubjects.map((subject) => [subject.subjectId, subject]));
      for (const custom of customSubjectsToActive(customRows, ancestorMap)) {
        catalogById.set(custom.subjectId, custom);
        labels.set(custom.subjectId, custom.name);
      }

      const highIncidenceIds = catalogSubjects
        .filter(
          (subject) =>
            resolveEffectiveIncidence(subject.subjectId, subject.incidence, goalBoards)
              .incidence >= 3,
        )
        .map((subject) => subject.subjectId);
      const coverageRows = await deps.subjectProgress.getForSubjects(userId, highIncidenceIds);
      const highIncidenceStudied = coverageRows.filter(
        (row) => row.reviewCount > 0 || row.questionsAttempted > 0,
      ).length;
      const examDate = studyGoal?.examDate ?? null;
      const coverage: CoverageView = {
        highIncidenceTotal: highIncidenceIds.length,
        highIncidenceStudied,
        percent:
          highIncidenceIds.length > 0
            ? Math.round((highIncidenceStudied / highIncidenceIds.length) * 100)
            : 0,
        examDate,
        daysToExam: examDate === null ? null : differenceInDays(today, examDate),
      };

      const activeSubjectIds = activeEntries
        .map((entry) => entry.subjectId)
        .filter((id) => catalogById.has(id));
      if (activeSubjectIds.length === 0) return { ...emptyOverview, coverage, questionBank };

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
        // A subject with no reviews yet is "new", not "on track": it was never
        // studied, so it should read as pending work rather than up-to-date.
        const reviewStatus: ReviewStatus =
          lastReviewDay === null ? 'new' : statusFor(weight, daysSinceReview);
        const alert = weight === 1 && daysSinceReview !== null && daysSinceReview > PROVISIONAL_REVIEW_INTERVAL_CONFIG.maximumDaysBySubjectWeight[1];

        // Breadcrumb: ancestors are [parent, …, root]; drop the great area (last)
        // so the row shows just the sub-path under it — e.g. "Cardiologia · Ritmo".
        // Reverse so it reads root-first: "Cardiologia · Ritmo" not "Ritmo · Cardiologia".
        const ancestorNames = catalogSubject.ancestorIds
          .slice(0, -1)
          .reverse()
          .map((id) => labels.get(id) ?? id)
          .filter((name) => name.length > 0);
        const path = ancestorNames.join(' · ');

        const effectiveIncidence = resolveEffectiveIncidence(
          subjectId,
          catalogSubject.incidence,
          goalBoards,
        );

        const view: SubjectProgressView = {
          subjectId,
          name: catalogSubject.name,
          weight,
          incidence: effectiveIncidence.incidence,
          incidenceSource: effectiveIncidence.source,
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

        const rootId = rootIdOf(subjectId, catalogSubject.ancestorIds);
        const bucket = areaAccumulator.get(rootId) ?? {
          rootId,
          subjects: [],
          correct: 0,
          attempted: 0,
        };
        bucket.subjects.push(view);
        bucket.correct += recentCorrect;
        bucket.attempted += recentAttempted;
        areaAccumulator.set(rootId, bucket);
      }

      const areas: AreaProgressView[] = [...areaAccumulator.entries()]
        .map(([rootId, bucket]) => ({
          areaId: rootId,
          name: labels.get(rootId) ?? rootId,
          rootName: labels.get(bucket.rootId) ?? bucket.rootId,
          effectiveAccuracy: calculateEffectiveAccuracy(bucket.correct, bucket.attempted),
          subjectCount: bucket.subjects.length,
          reviewedCount: bucket.subjects.filter((subject) => subject.reviewCount > 0).length,
          subjects: bucket.subjects.sort((a, b) => a.name.localeCompare(b.name)),
        }))
        .sort((a, b) => a.name.localeCompare(b.name));

      const totalActiveSubjects = activeSubjectIds.length;
      const estimatedCycleDays = Math.ceil(totalActiveSubjects / dailyGoalBlocks);


      return {
        areas,
        questionBank,
        totalActiveSubjects,
        dailyGoalBlocks,
        estimatedCycleDays,
        alerts,
        coverage,
      };
    },
  };
}
