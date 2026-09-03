import { BLOCK_SIZE } from '@/engine/compose-plan';
import { addDays, toLogicalDay } from '@/shared/logical-clock';

import type { AccountService } from '@/modules/account/account.service';
import type { ActiveSetService } from '@/modules/active-set/active-set.service';
import type { CatalogService } from '@/modules/catalog/catalog.service';

export interface OnboardingInput {
  journeyStage: string;
  dailyGoal?: number;
  focusAreas?: string[];
  timezone?: string;
}

export interface OnboardingResult {
  activeSubjectCount: number;
  cycleDays: number;
  dailyGoal: number;
}

export interface OnboardingServiceDeps {
  account: AccountService;
  catalog: CatalogService;
  activeSet: ActiveSetService;
  now: () => Date;
}

export interface OnboardingService {
  onboard(userId: string, email: string, input: OnboardingInput): Promise<OnboardingResult>;
}

export function createOnboardingService(deps: OnboardingServiceDeps): OnboardingService {
  return {
    async onboard(userId, email, input) {
      await deps.account.ensureUser(userId, email, input.timezone);

      const preferences = await deps.account.updatePreferences(userId, {
        journeyStage: input.journeyStage,
        dailyGoal: input.dailyGoal,
        focusAreas: input.focusAreas,
        timezone: input.timezone,
      });

      const effective = await deps.account.getEffectivePreferences(userId);
      const today = toLogicalDay(deps.now(), effective.timezone);
      const dailyGoalBlocks = Math.max(1, Math.round(preferences.dailyGoal / BLOCK_SIZE));

      const version = await deps.catalog.getCurrentVersion();
      if (version === null) {
        return { activeSubjectCount: 0, cycleDays: 0, dailyGoal: preferences.dailyGoal };
      }

      const subjects = await deps.catalog.getActiveSubjects(version);
      // If the user picked focus areas (grande área root ids), keep only subjects
      // that descend from one of them. Empty ⇒ activate everything (current default).
      const focus = new Set(input.focusAreas ?? []);
      const filtered =
        focus.size === 0
          ? subjects
          : subjects.filter((subject) => {
              const root = subject.ancestorIds[subject.ancestorIds.length - 1];
              return root !== undefined && focus.has(root);
            });
      // Deterministic order so the same catalog always staggers identically.
      const ordered = [...filtered].sort((a, b) => a.subjectId.localeCompare(b.subjectId));
      const cycleDays = Math.max(1, Math.ceil(ordered.length / dailyGoalBlocks));

      // Spread entry days backward across the first cycle so subjects come due
      // in a staggered rotation instead of all at once.
      const entries = ordered.map((subject, index) => ({
        subjectId: subject.subjectId,
        entryDay: addDays(today, -(index % cycleDays)),
      }));
      await deps.activeSet.addMany(userId, entries);

      return {
        activeSubjectCount: ordered.length,
        cycleDays,
        dailyGoal: preferences.dailyGoal,
      };
    },
  };
}
