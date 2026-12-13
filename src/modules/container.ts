/**
 * Composition root. Wires each module's repository to its service for a given
 * executor, and exposes the transactional entry points the API routes call.
 *
 * Keeping the wiring here (rather than importing one module's service from
 * another) preserves the boundary rule: modules depend only on the interfaces
 * declared in their own files, never on a sibling module's concrete wiring.
 */
import { getDatabase, type Executor } from '@/db/client';
import { getLogger } from '@/lib/logger';
import { toLogicalDay } from '@/shared/logical-clock';

import { createAccountRepository } from './account/account.repository';
import { createAccountService, type AccountService } from './account/account.service';
import { createAchievementsRepository } from './achievements/achievements.repository';
import {
  createAchievementsService,
  type AchievementsService,
} from './achievements/achievements.service';
import { createActiveSetRepository } from './active-set/active-set.repository';
import { createActiveSetService, type ActiveSetService } from './active-set/active-set.service';
import { createAuthRepository } from './auth/auth.repository';
import { createAuthService, type AuthService } from './auth/auth.service';
import { createCustomSubjectRepository } from './custom-subject/custom-subject.repository';
import {
  createCustomSubjectService,
  type CustomSubjectService,
} from './custom-subject/custom-subject.service';
import { createCatalogRepository } from './catalog/catalog.repository';
import { createCatalogService, type CatalogService } from './catalog/catalog.service';
import { createDayPlanRepository } from './day-plan/day-plan.repository';
import { createDayPlanService, type DayPlanService } from './day-plan/day-plan.service';
import { ensureDayOpen, type DayOpenResult } from './day-plan/ensure-day-open';
import { createGoalRepository } from './goal/goal.repository';
import { createGoalService, type GoalService } from './goal/goal.service';
import { createOnboardingService, type OnboardingService } from './onboarding/onboarding.service';
import { createSocialRepository } from './social/social.repository';
import { createSocialService, type SocialService } from './social/social.service';
import { createQuestionBankRepository } from './question-bank/question-bank.repository';
import {
  createQuestionBankService,
  type QuestionBankService,
} from './question-bank/question-bank.service';
import { createProgressService, type ProgressService } from './progress/progress.service';
import {
  createReconciliationService,
  type ReconciliationService,
} from './reconciliation/reconciliation.service';
import { createSettingsRepository } from './settings/settings.repository';
import {
  createSettingsService,
  type ResetCounts,
  type SettingsService,
} from './settings/settings.service';
import { createReviewLogRepository, type ReviewLogRepository } from './review-log/review-log.repository';
import {
  getReviewHistory as performGetReviewHistory,
  registerBlock as performRegisterBlock,
  undoLastReview as performUndoLastReview,
  type RegisterBlockResult,
  type ReviewHistoryDay,
  type ReviewLogDeps,
  type UndoLastReviewResult,
} from './review-log/review-log.service';
import { createStreakRepository } from './streak/streak.repository';
import { createStreakService, type StreakService } from './streak/streak.service';
import { createSubjectProgressRepository } from './subject-progress/subject-progress.repository';
import {
  createSubjectProgressService,
  type SubjectProgressService,
} from './subject-progress/subject-progress.service';

export interface Services {
  catalog: CatalogService;
  activeSet: ActiveSetService;
  subjectProgress: SubjectProgressService;
  account: AccountService;
  auth: AuthService;
  streak: StreakService;
  dayPlan: DayPlanService;
  reconciliation: ReconciliationService;
  reviewLogRepository: ReviewLogRepository;
  progress: ProgressService;
  onboarding: OnboardingService;
  customSubject: CustomSubjectService;
  goal: GoalService;
  questionBank: QuestionBankService;
  settings: SettingsService;
  achievements: AchievementsService;
  social: SocialService;
}

/** Build every service bound to a single executor (the db or a transaction). */
export function buildServices(exec: Executor): Services {
  const catalog = createCatalogService(createCatalogRepository(exec));
  const activeSet = createActiveSetService(createActiveSetRepository(exec));
  const subjectProgress = createSubjectProgressService(createSubjectProgressRepository(exec));
  const account = createAccountService(createAccountRepository(exec));
  const auth = createAuthService(createAuthRepository(exec));
  const streak = createStreakService(createStreakRepository(exec));
  const reviewLogRepository = createReviewLogRepository(exec);
  const customSubjectRepository = createCustomSubjectRepository(exec);
  const goal = createGoalService(createGoalRepository(exec));

  const dayPlan = createDayPlanService({
    repository: createDayPlanRepository(exec),
    catalog,
    activeSet,
    subjectProgress,
    account,
    customSubjects: customSubjectRepository,
    goal,
  });

  const reconciliation = createReconciliationService({
    streak,
    reviewLog: reviewLogRepository,
  });

  const now = () => new Date();
  const questionBank = createQuestionBankService({
    repository: createQuestionBankRepository(exec),
    catalog,
    subjectProgress,
    account,
    dayPlan,
    streak,
    now,
    logicalDayFor: async (userId) => {
      const preferences = await account.getEffectivePreferences(userId);
      return toLogicalDay(new Date(), preferences.timezone);
    },
  });
  const progress = createProgressService({
    account,
    catalog,
    activeSet,
    subjectProgress,
    customSubjects: customSubjectRepository,
    goal,
    questionBank,
    now,
  });
  const onboarding = createOnboardingService({ account, catalog, activeSet, now });
  const customSubject = createCustomSubjectService({
    repository: customSubjectRepository,
    catalog,
  });

  const settings = createSettingsService({
    repository: createSettingsRepository(exec),
    catalog,
  });
  const achievements = createAchievementsService(createAchievementsRepository(exec));
  const social = createSocialService(createSocialRepository(exec));

  return {
    catalog,
    activeSet,
    subjectProgress,
    account,
    auth,
    streak,
    dayPlan,
    reconciliation,
    reviewLogRepository,
    progress,
    onboarding,
    customSubject,
    goal,
    questionBank,
    settings,
    achievements,
    social,
  };
}

/** Services bound to the pooled database, for read/simple-write endpoints. */
export function getServices(): Services {
  return buildServices(getDatabase());
}

function reviewLogDeps(services: Services): ReviewLogDeps {
  return {
    reviewLog: services.reviewLogRepository,
    subjectProgress: services.subjectProgress,
    dayPlan: services.dayPlan,
    streak: services.streak,
  };
}

async function resolveLogicalDay(userId: string): Promise<string> {
  const preferences = await getServices().account.getEffectivePreferences(userId);
  return toLogicalDay(new Date(), preferences.timezone);
}

// ── Transactional entry points ───────────────────────────────────────────────

/** THE SINGLE GATE — reconcile missed days and open today's plan. */
export async function openDay(userId: string): Promise<DayOpenResult> {
  const result = await getDatabase().transaction((tx) => {
    const services = buildServices(tx);
    return ensureDayOpen(
      {
        account: services.account,
        reconciliation: services.reconciliation,
        dayPlan: services.dayPlan,
        streak: services.streak,
        now: () => new Date(),
      },
      userId,
    );
  });
  getLogger().info(
    {
      logicalDay: result.logicalDay,
      planId: result.plan.planId,
      planItems: result.plan.items.length,
      reconciledDays: result.reconciledDays.length,
    },
    'day_plan.opened',
  );
  return result;
}

export async function registerBlock(
  userId: string,
  params: { subjectId: string; correctCount: number; idempotencyKey: string },
): Promise<RegisterBlockResult> {
  const logicalDay = await resolveLogicalDay(userId);
  const result = await getDatabase().transaction((tx) =>
    performRegisterBlock(reviewLogDeps(buildServices(tx)), { userId, logicalDay, ...params }),
  );
  getLogger().info(
    {
      logicalDay,
      subjectId: params.subjectId,
      duplicate: result.duplicate,
      origin: result.review.origin,
      remainingItems: result.remainingItems,
    },
    'review.registered',
  );
  return result;
}

export async function undoLastReview(userId: string): Promise<UndoLastReviewResult> {
  const logicalDay = await resolveLogicalDay(userId);
  const result = await getDatabase().transaction((tx) =>
    performUndoLastReview(reviewLogDeps(buildServices(tx)), { userId, logicalDay }),
  );
  getLogger().info(
    { logicalDay, undone: result.undone, subjectId: result.review?.subjectId },
    'review.undone',
  );
  return result;
}

export async function getReviewHistory(userId: string): Promise<ReviewHistoryDay[]> {
  const logicalDay = await resolveLogicalDay(userId);
  return performGetReviewHistory(
    { reviewLog: getServices().reviewLogRepository },
    { userId, logicalDay },
  );
}

export async function addSubjectToDay(
  userId: string,
  subjectId: string,
): Promise<import('./day-plan/day-plan.service').AddSubjectResult> {
  const logicalDay = await resolveLogicalDay(userId);
  return getDatabase().transaction((tx) =>
    buildServices(tx).dayPlan.addSubjectToDay(userId, logicalDay, subjectId),
  );
}

export async function resetProgress(
  userId: string,
  input: Parameters<SettingsService['resetProgress']>[1],
): Promise<ResetCounts> {
  const counts = await getDatabase().transaction((tx) =>
    buildServices(tx).settings.resetProgress(userId, input),
  );
  getLogger().warn(
    { scope: input.scope, areaId: input.areaId ?? null, includeNotes: input.includeNotes, counts },
    'progress.reset',
  );
  return counts;
}

export function resetPassword(token: string, password: string): Promise<boolean> {
  return getDatabase().transaction((tx) => buildServices(tx).auth.resetPassword(token, password));
}
