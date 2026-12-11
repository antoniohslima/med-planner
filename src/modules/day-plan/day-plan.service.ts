import { BLOCK_SIZE, composePlan } from '@/engine/compose-plan';
import { PROVISIONAL_REVIEW_INTERVAL_CONFIG } from '@/engine/review-intervals';
import type { Snapshot, SubjectId, SubjectSnapshot } from '@/engine/types';
import { resolveEffectiveIncidence } from '@/lib/board-incidence';
import { differenceInDays } from '@/shared/logical-clock';

import type { AccountService } from '@/modules/account/account.service';
import type { ActiveSetService } from '@/modules/active-set/active-set.service';
import type { CatalogService } from '@/modules/catalog/catalog.service';
import { customSubjectsToActive } from '@/modules/custom-subject/custom-subject.mapper';
import type { CustomSubjectRepository } from '@/modules/custom-subject/custom-subject.repository';
import type { GoalService } from '@/modules/goal/goal.service';
import type { SubjectProgressService } from '@/modules/subject-progress/subject-progress.service';

import type {
  DayPlanRepository,
  PlanItemRow,
  PlanItemStatus,
} from './day-plan.repository';

/** Version of the snapshot-building logic; bump when its shape/semantics change. */
export const SNAPSHOT_VERSION = 4;

/** Per-item factors persisted to plan_item.factors (jsonb). */
export interface StoredPlanFactors {
  importance: number;
  deficit: number;
  urgency: number;
  focusBoost: number;
  priority: number;
  effectiveAccuracy: number;
  daysSinceReview: number;
  kind?: 'new' | 'review';
  reason?: string;
  overdueDays?: number;
  nextReviewInDays?: number;
  incidence?: number;
  incidenceSource?: 'board' | 'general';
}

export interface PlanItemView {
  id: string;
  subjectId: string;
  subjectName: string;
  blocks: number;
  origin: PlanItemRow['origin'];
  status: PlanItemStatus;
  priority: number;
  effectiveAccuracy: number;
  daysSinceReview: number;
  kind: 'new' | 'review';
  whyToday: string;
  nextReviewInDays: number;
}

export interface DayPlanView {
  planId: string;
  logicalDay: string;
  items: PlanItemView[];
  totalBlocks: number;
  doneBlocks: number;
  pendingBlocks: number;
  complete: boolean;
  newQuestions: number;
  reviewQuestions: number;
  newDoneQuestions: number;
  reviewDoneQuestions: number;
}

export interface DayPlanServiceDeps {
  repository: DayPlanRepository;
  catalog: CatalogService;
  activeSet: ActiveSetService;
  subjectProgress: SubjectProgressService;
  account: AccountService;
  customSubjects: CustomSubjectRepository;
  goal: GoalService;
}

export type AddSubjectResult =
  | { ok: true; view: DayPlanView }
  | { ok: false; reason: 'subject_not_active' | 'plan_not_open' | 'already_in_plan' };

export interface DayPlanService {
  buildSnapshot(userId: string, logicalDay: string): Promise<Snapshot>;
  openDay(userId: string, logicalDay: string): Promise<DayPlanView>;
  getPlanView(userId: string, logicalDay: string): Promise<DayPlanView | null>;
  getItemsForDay(
    userId: string,
    logicalDay: string,
  ): Promise<{ planId: string; items: PlanItemRow[] } | null>;
  setItemStatus(itemId: string, status: PlanItemStatus): Promise<void>;
  /** Change an item's status only if it belongs to `userId`. Returns success. */
  updateItemStatus(userId: string, itemId: string, status: PlanItemStatus): Promise<boolean>;
  /**
   * Manually append a subject to today's plan as a single-block item. The
   * subject must be in the user's active set (catalog or custom). Duplicates
   * on the same day are rejected.
   */
  addSubjectToDay(
    userId: string,
    logicalDay: string,
    subjectId: string,
  ): Promise<AddSubjectResult>;
}

const clampWeight = (weight: number): SubjectSnapshot['weight'] => {
  const rounded = Math.round(weight);
  const bounded = Math.min(5, Math.max(1, rounded));
  return bounded as SubjectSnapshot['weight'];
};

function whyTodayText(
  factors: Partial<StoredPlanFactors>,
  kind: 'new' | 'review',
): string {
  const days = factors.daysSinceReview ?? 0;
  const overdue = factors.overdueDays ?? 0;
  switch (factors.reason) {
    case 'new_high_incidence':
      return factors.incidenceSource === 'board'
        ? 'Assunto novo e de alta incidência nas suas bancas'
        : 'Assunto novo e de alta incidência nas provas';
    case 'new_subject':
      return 'Assunto novo, ainda não visto';
    case 'overdue_review':
      return overdue > 0
        ? `Revisão vencida há ${overdue} ${overdue === 1 ? 'dia' : 'dias'}`
        : `Revisão vencida — última vez há ${days} dias`;
    case 'due_review':
      return `Chegou a hora de revisar — última vez há ${days} dias`;
    case 'recent_error':
      return 'Você errou bastante na última vez';
    case 'low_accuracy':
      return 'Seu acerto recente neste assunto está baixo';
    default:
      return kind === 'new'
        ? 'Assunto novo, ainda não visto'
        : `Revisão programada — última vez há ${days} dias`;
  }
}

export function createDayPlanService(deps: DayPlanServiceDeps): DayPlanService {
  const { repository, catalog, activeSet, subjectProgress, account, customSubjects, goal } = deps;

  async function subjectNames(userId: string): Promise<Map<string, string>> {
    const version = await catalog.getCurrentVersion();
    const [subjects, customs] = await Promise.all([
      version === null ? Promise.resolve([]) : catalog.getActiveSubjects(version),
      customSubjects.list(userId),
    ]);
    const names = new Map<string, string>();
    for (const subject of subjects) names.set(subject.subjectId, subject.name);
    for (const custom of customs) names.set(custom.id, custom.name);
    return names;
  }

  async function buildSnapshot(userId: string, logicalDay: string): Promise<Snapshot> {
    const [preferences, catalogVersion, activeEntries, studyGoal] = await Promise.all([
      account.getEffectivePreferences(userId),
      catalog.getCurrentVersion(),
      activeSet.listActive(userId),
      goal.getGoal(userId),
    ]);
    const goalBoards = studyGoal?.configured ? studyGoal.boards : [];

    if (catalogVersion === null || activeEntries.length === 0) {
      return {
        snapshotVersion: SNAPSHOT_VERSION,
        logicalDay,
        dailyGoal: preferences.dailyGoal,
        catalogVersion: catalogVersion ?? 0,
        subjects: [],
      };
    }

    const [catalogSubjects, ancestorMap, customRows] = await Promise.all([
      catalog.getActiveSubjects(catalogVersion),
      catalog.getAncestorMap(catalogVersion),
      customSubjects.list(userId),
    ]);
    const catalogById = new Map(catalogSubjects.map((subject) => [subject.subjectId, subject]));
    for (const custom of customSubjectsToActive(customRows, ancestorMap)) {
      catalogById.set(custom.subjectId, custom);
    }
    const focusAreas = new Set(preferences.focusAreas);

    const subjectIds = activeEntries
      .map((entry) => entry.subjectId)
      .filter((id) => catalogById.has(id));
    const progressRows = await subjectProgress.getForSubjects(userId, subjectIds);
    const progressById = new Map(progressRows.map((row) => [row.subjectId, row]));

    const subjects: SubjectSnapshot[] = [];
    for (const entry of activeEntries) {
      const catalogSubject = catalogById.get(entry.subjectId);
      if (!catalogSubject) continue; // archived or not a subject in the live version

      const progress = progressById.get(entry.subjectId);
      const recentScores = progress?.recentScores ?? [];
      const recentCorrect = recentScores.reduce((sum, score) => sum + score, 0);
      const recentAttempted = recentScores.length * BLOCK_SIZE;

      const lastDay = progress?.lastReviewDay ?? entry.entryDay ?? logicalDay;
      const daysSinceReview = Math.max(0, differenceInDays(lastDay, logicalDay));

      const inFocus =
        focusAreas.has(entry.subjectId) ||
        catalogSubject.ancestorIds.some((ancestor) => focusAreas.has(ancestor));

      const effectiveIncidence = resolveEffectiveIncidence(
        entry.subjectId,
        catalogSubject.incidence,
        goalBoards,
      );

      subjects.push({
        subjectId: entry.subjectId as SubjectId,
        weight: clampWeight(catalogSubject.weight),
        incidence: effectiveIncidence.incidence,
        incidenceSource: effectiveIncidence.source,
        recentCorrect,
        recentAttempted,
        daysSinceReview,
        inFocus,
        reviewCount: progress?.reviewCount ?? 0,
        questionsAttempted: progress?.questionsAttempted ?? 0,
        lastBlockCorrect: recentScores.at(-1) ?? null,
      });
    }

    return {
      snapshotVersion: SNAPSHOT_VERSION,
      logicalDay,
      dailyGoal: preferences.dailyGoal,
      catalogVersion,
      subjects,
    };
  }

  function toView(
    planId: string,
    logicalDay: string,
    items: PlanItemRow[],
    names: Map<string, string>,
  ): DayPlanView {
    const itemViews: PlanItemView[] = items.map((item) => {
      const factors = (item.factors ?? {}) as Partial<StoredPlanFactors>;
      const kind = factors.kind ?? ((factors.daysSinceReview ?? 0) > 0 ? 'review' : 'new');
      return {
        id: item.id,
        subjectId: item.subjectId,
        subjectName: names.get(item.subjectId) ?? item.subjectId,
        blocks: item.blocks,
        origin: item.origin,
        status: item.status,
        priority: factors.priority ?? 0,
        effectiveAccuracy: factors.effectiveAccuracy ?? 0,
        daysSinceReview: factors.daysSinceReview ?? 0,
        kind,
        whyToday: whyTodayText(factors, kind),
        nextReviewInDays:
          factors.nextReviewInDays ?? PROVISIONAL_REVIEW_INTERVAL_CONFIG.unratedDays,
      };
    });

    const totalBlocks = itemViews.reduce((sum, item) => sum + item.blocks, 0);
    const doneBlocks = itemViews
      .filter((item) => item.status === 'done')
      .reduce((sum, item) => sum + item.blocks, 0);
    const pendingBlocks = itemViews
      .filter((item) => item.status === 'pending')
      .reduce((sum, item) => sum + item.blocks, 0);
    const complete = itemViews.every((item) => item.status !== 'pending');
    const questionsOf = (kind: 'new' | 'review', status?: PlanItemStatus) =>
      itemViews
        .filter((item) => item.kind === kind && (status === undefined || item.status === status))
        .reduce((sum, item) => sum + item.blocks * BLOCK_SIZE, 0);

    return {
      planId,
      logicalDay,
      items: itemViews,
      totalBlocks,
      doneBlocks,
      pendingBlocks,
      complete,
      newQuestions: questionsOf('new'),
      reviewQuestions: questionsOf('review'),
      newDoneQuestions: questionsOf('new', 'done'),
      reviewDoneQuestions: questionsOf('review', 'done'),
    };
  }

  async function openDay(userId: string, logicalDay: string): Promise<DayPlanView> {
    const names = await subjectNames(userId);

    const existing = await repository.findPlan(userId, logicalDay);
    if (existing) {
      const existingItems = await repository.getItems(existing.id);
      if (existingItems.length > 0) {
        // Regenerate today's plan when the daily goal changed and the user has
        // not started yet (every item still pending, none added by hand). This
        // lets a goal change in settings take effect the same day.
        const storedGoal = (existing.snapshotFactors as { dailyGoal?: number } | null)?.dailyGoal;
        const preferences = await account.getEffectivePreferences(userId);
        const notStarted = existingItems.every((item) => item.status === 'pending');
        const noManualItems = existingItems.every((item) => item.origin !== 'manual');
        if (
          notStarted &&
          noManualItems &&
          typeof storedGoal === 'number' &&
          storedGoal !== preferences.dailyGoal
        ) {
          const snapshot = await buildSnapshot(userId, logicalDay);
          const regenerated = composePlan(snapshot);
          await repository.deleteItems(existing.id);
          if (regenerated.items.length > 0) {
            await repository.insertItems(
              regenerated.items.map((item) => ({
                planId: existing.id,
                subjectId: item.subjectId,
                blocks: item.blocks,
                origin: item.origin,
                status: 'pending' as const,
                factors: {
                  ...item.factors,
                  priority: item.priority,
                  effectiveAccuracy: item.effectiveAccuracy,
                  daysSinceReview: item.daysSinceReview,
                  kind: item.kind,
                  reason: item.reason,
                  overdueDays: item.overdueDays,
                  nextReviewInDays: item.nextReviewInDays,
                  incidence: item.incidence,
                  incidenceSource: item.incidenceSource,
                } satisfies StoredPlanFactors,
              })),
            );
          }
          await repository.setSnapshotFactors(existing.id, {
            dailyGoal: snapshot.dailyGoal,
            catalogVersion: snapshot.catalogVersion,
            constraintsApplied: regenerated.constraintsApplied,
          });
          return toView(existing.id, logicalDay, await repository.getItems(existing.id), names);
        }
        return toView(existing.id, logicalDay, existingItems, names);
      }

      // Backfill plans created before onboarding completion.
      const snapshot = await buildSnapshot(userId, logicalDay);
      const generated = composePlan(snapshot);
      if (generated.items.length > 0) {
        await repository.insertItems(
          generated.items.map((item) => ({
            planId: existing.id,
            subjectId: item.subjectId,
            blocks: item.blocks,
            origin: item.origin,
            status: 'pending' as const,
            factors: {
              ...item.factors,
              priority: item.priority,
              effectiveAccuracy: item.effectiveAccuracy,
              daysSinceReview: item.daysSinceReview,
              kind: item.kind,
              reason: item.reason,
              overdueDays: item.overdueDays,
              nextReviewInDays: item.nextReviewInDays,
                  incidence: item.incidence,
                  incidenceSource: item.incidenceSource,
            } satisfies StoredPlanFactors,
          })),
        );
      }

      return toView(existing.id, logicalDay, await repository.getItems(existing.id), names);
    }

    const snapshot = await buildSnapshot(userId, logicalDay);
    const generated = composePlan(snapshot);
    const { id, created } = await repository.insertPlan({
      userId,
      logicalDay,
      engineVersion: generated.engineVersion,
      snapshotVersion: snapshot.snapshotVersion,
      snapshotFactors: {
        dailyGoal: snapshot.dailyGoal,
        catalogVersion: snapshot.catalogVersion,
        constraintsApplied: generated.constraintsApplied,
      },
    });

    if (created) {
      await repository.insertItems(
        generated.items.map((item) => ({
          planId: id,
          subjectId: item.subjectId,
          blocks: item.blocks,
          origin: item.origin,
          status: 'pending' as const,
          factors: {
            ...item.factors,
            priority: item.priority,
            effectiveAccuracy: item.effectiveAccuracy,
            daysSinceReview: item.daysSinceReview,
            kind: item.kind,
            reason: item.reason,
            overdueDays: item.overdueDays,
            nextReviewInDays: item.nextReviewInDays,
                  incidence: item.incidence,
                  incidenceSource: item.incidenceSource,
          } satisfies StoredPlanFactors,
        })),
      );
    }

    return toView(id, logicalDay, await repository.getItems(id), names);
  }

  return {
    buildSnapshot,
    openDay,

    async getPlanView(userId, logicalDay) {
      const plan = await repository.findPlan(userId, logicalDay);
      if (!plan) return null;
      const names = await subjectNames(userId);
      return toView(plan.id, logicalDay, await repository.getItems(plan.id), names);
    },

    async getItemsForDay(userId, logicalDay) {
      const plan = await repository.findPlan(userId, logicalDay);
      if (!plan) return null;
      return { planId: plan.id, items: await repository.getItems(plan.id) };
    },

    setItemStatus(itemId, status) {
      return repository.setItemStatus(itemId, status);
    },

    async updateItemStatus(userId, itemId, status) {
      const owner = await repository.getItemOwner(itemId);
      if (!owner || owner.userId !== userId) return false;
      await repository.setItemStatus(itemId, status);
      return true;
    },

    async addSubjectToDay(userId, logicalDay, subjectId) {
      const plan = await repository.findPlan(userId, logicalDay);
      if (!plan) return { ok: false, reason: 'plan_not_open' };

      const activeEntries = await activeSet.listActive(userId);
      const isActive = activeEntries.some((entry) => entry.subjectId === subjectId);
      if (!isActive) return { ok: false, reason: 'subject_not_active' };

      const items = await repository.getItems(plan.id);
      if (items.some((item) => item.subjectId === subjectId)) {
        return { ok: false, reason: 'already_in_plan' };
      }

      const [progress] = await subjectProgress.getForSubjects(userId, [subjectId]);
      const recentScores = progress?.recentScores ?? [];
      const recentCorrect = recentScores.reduce((sum, score) => sum + score, 0);
      const recentAttempted = recentScores.length * BLOCK_SIZE;
      const effectiveAccuracy = recentAttempted > 0 ? recentCorrect / recentAttempted : 0;
      const lastDay = progress?.lastReviewDay ?? null;
      const daysSinceReview = lastDay ? Math.max(0, differenceInDays(lastDay, logicalDay)) : 0;

      const studied =
        (progress?.reviewCount ?? 0) > 0 || (progress?.questionsAttempted ?? 0) > 0;
      const factors: StoredPlanFactors = {
        importance: 0,
        deficit: 0,
        urgency: 0,
        focusBoost: 0,
        priority: 0,
        effectiveAccuracy,
        daysSinceReview,
        kind: studied ? 'review' : 'new',
        reason: studied ? 'scheduled_review' : 'new_subject',
        overdueDays: 0,
        nextReviewInDays: PROVISIONAL_REVIEW_INTERVAL_CONFIG.unratedDays,
      };

      await repository.insertItems([
        {
          planId: plan.id,
          subjectId,
          blocks: 1,
          origin: 'manual',
          status: 'pending',
          factors,
        },
      ]);

      const names = await subjectNames(userId);
      return {
        ok: true,
        view: toView(plan.id, logicalDay, await repository.getItems(plan.id), names),
      };
    },
  };
}
