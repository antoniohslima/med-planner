import { describe, expect, it } from 'vitest';

import type { AccountRepository, PreferencesRow } from '@/modules/account/account.repository';
import { createAccountService } from '@/modules/account/account.service';
import type { ActiveSetService } from '@/modules/active-set/active-set.service';
import type { ActiveSubject, CatalogService } from '@/modules/catalog/catalog.service';

import { createOnboardingService } from '../onboarding.service';

function subject(subjectId: string, root: string): ActiveSubject {
  return {
    subjectId,
    name: subjectId,
    weight: 3,
    incidence: 3,
    ancestorIds: [`${root}-area`, root],
  } as ActiveSubject;
}

function setup(catalogVersion: number | null) {
  let timezone = 'America/Sao_Paulo';
  let preferences: PreferencesRow | null = null;
  const repository: AccountRepository = {
    async getUser(userId) {
      return { id: userId, email: 'qa@test.com', timezone };
    },
    async ensureUser() {},
    async setTimezone(_userId, value) {
      timezone = value;
    },
    async getPreferences() {
      return preferences;
    },
    async upsertPreferences(userId, input) {
      preferences = { userId, ...input };
    },
  };
  const added: { subjectId: string; entryDay: string }[] = [];
  const activeSet = {
    async addMany(_userId: string, entries: { subjectId: string; entryDay: string }[]) {
      added.push(...entries);
    },
  } as unknown as ActiveSetService;
  const catalog = {
    async getCurrentVersion() {
      return catalogVersion;
    },
    async getActiveSubjects() {
      return [subject('cm-a', 'cm'), subject('cm-b', 'cm'), subject('ped-a', 'ped')];
    },
  } as unknown as CatalogService;
  const service = createOnboardingService({
    account: createAccountService(repository),
    catalog,
    activeSet,
    now: () => new Date('2026-12-13T15:00:00Z'),
  });
  return { service, added, getTimezone: () => timezone, getPreferences: () => preferences };
}

describe('onboarding service', () => {
  it('saves preferences and activates only subjects under the chosen focus areas', async () => {
    const { service, added, getTimezone, getPreferences } = setup(1);

    const result = await service.onboard('user-1', 'qa@test.com', {
      journeyStage: 'start',
      dailyGoal: 10,
      focusAreas: ['cm'],
      timezone: 'Europe/Lisbon',
    });

    expect(getTimezone()).toBe('Europe/Lisbon');
    expect(getPreferences()?.dailyGoal).toBe(10);
    expect(added.map((entry) => entry.subjectId)).toEqual(['cm-a', 'cm-b']);
    expect(result).toEqual({ activeSubjectCount: 2, cycleDays: 1, dailyGoal: 10 });
  });

  it('activates every subject when no focus area is chosen and staggers entry days', async () => {
    const { service, added } = setup(1);

    const result = await service.onboard('user-1', 'qa@test.com', {
      journeyStage: 'start',
      dailyGoal: 10,
    });

    expect(result.activeSubjectCount).toBe(3);
    expect(result.cycleDays).toBe(2);
    expect(added.map((entry) => entry.entryDay)).toEqual(['2026-12-13', '2026-12-12', '2026-12-13']);
  });

  it('returns an empty rotation when no catalog is published', async () => {
    const { service, added } = setup(null);

    const result = await service.onboard('user-1', 'qa@test.com', { journeyStage: 'start' });

    expect(result.activeSubjectCount).toBe(0);
    expect(added).toHaveLength(0);
  });
});
