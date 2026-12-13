import { describe, expect, it } from 'vitest';

import type { AchievementsRepository } from '../achievements.repository';
import {
  AchievementsValidationError,
  createAchievementsService,
} from '../achievements.service';

function fakeRepository(
  overrides: {
    privacy?: 'public' | 'friends' | 'private';
    friends?: boolean;
  } = {},
): AchievementsRepository & {
  unlocks: Map<string, { achievementId: string; unlockedAt: Date }[]>;
  highlights: Map<string, string[]>;
} {
  const unlocks = new Map<string, { achievementId: string; unlockedAt: Date }[]>();
  const highlights = new Map<string, string[]>();
  return {
    unlocks,
    highlights,
    async getUser(userId) {
      return { id: userId, email: 'marina.silva@example.com', timezone: 'America/Recife', createdAt: new Date('2026-11-10T12:00:00.000Z') };
    },
    async listAttempts(userId) {
      if (userId !== 'owner') return [];
      return [
        {
          questionId: 'q1',
          subjectId: 'cm-neuro-meningite',
          sessionId: 's1',
          correct: true,
          metacognition: 'correct',
          nextReviewDay: '2027-01-01',
          createdAt: new Date('2026-12-12T13:00:00.000Z'),
        },
      ];
    },
    async listQuestions() {
      return [
        { id: 'q1', subjectId: 'cm-neuro-meningite', status: 'valid', process: 'SES-PE' },
      ];
    },
    async listCatalogNodes() {
      return [
        { id: 'cm', parentId: null, name: 'Clínica Médica' },
        { id: 'cm-neuro', parentId: 'cm', name: 'Neurologia' },
        { id: 'cm-neuro-meningite', parentId: 'cm-neuro', name: 'Meningites' },
      ];
    },
    async listUnlocks(userId) {
      return unlocks.get(userId) ?? [];
    },
    async insertUnlocks(userId, achievementIds) {
      const current = unlocks.get(userId) ?? [];
      for (const achievementId of achievementIds) {
        if (!current.some((row) => row.achievementId === achievementId)) {
          current.push({ achievementId, unlockedAt: new Date('2026-12-12T13:00:00.000Z') });
        }
      }
      unlocks.set(userId, current);
    },
    async listHighlights(userId) {
      return highlights.get(userId) ?? [];
    },
    async replaceHighlights(userId, achievementIds) {
      highlights.set(userId, achievementIds);
    },
    async getProfileSettings() {
      return { displayName: null, school: 'IMIP', privacy: overrides.privacy ?? ('public' as const) };
    },
    async getSpecialty() {
      return 'Pediatria';
    },
    async areFriends() {
      return overrides.friends ?? false;
    },
  };
}

describe('achievements service', () => {
  it('hides title and art of locked achievements in the own gallery', async () => {
    const service = createAchievementsService(fakeRepository());
    const gallery = await service.getGallery('owner');
    const locked = gallery.achievements.find((entry) => entry.id === 'mestre-pediatria')!;
    expect(locked.unlocked).toBe(false);
    expect(locked.title).toBeNull();
    expect(locked.art).toBeNull();
    expect(locked.description).toContain('Pediatria');
    const unlocked = gallery.achievements.find((entry) => entry.id === 'primeiro-pulso')!;
    expect(unlocked.title).toBe('Primeiro Pulso');
    expect(unlocked.art).toContain('/emblemas/');
  });

  it('persists unlocks once and validates highlights', async () => {
    const repository = fakeRepository();
    const service = createAchievementsService(repository);
    await service.getGallery('owner');
    const countAfterFirst = repository.unlocks.get('owner')!.length;
    await service.getGallery('owner');
    expect(repository.unlocks.get('owner')).toHaveLength(countAfterFirst);

    const gallery = await service.setHighlights('owner', ['primeiro-pulso']);
    expect(gallery.highlights).toEqual(['primeiro-pulso']);
    await expect(service.setHighlights('owner', ['mestre-pediatria'])).rejects.toBeInstanceOf(
      AchievementsValidationError,
    );
    await expect(
      service.setHighlights('owner', Array.from({ length: 9 }, (_, i) => `x${i}`)),
    ).rejects.toBeInstanceOf(AchievementsValidationError);
  });

  it('reveals highlighted emblems on another student profile with viewer progress', async () => {
    const service = createAchievementsService(fakeRepository());
    await service.setHighlights('owner', ['primeiro-pulso']);
    const profile = await service.getProfile('viewer', 'owner');
    expect(profile?.displayName).toBe('Marina Silva');
    expect(profile?.highlights[0]).toMatchObject({
      title: 'Primeiro Pulso',
      viewerUnlocked: false,
      viewerCurrent: 0,
      viewerTarget: 1,
    });
    expect(profile?.highlights[0].art).toContain('/emblemas/');
  });
  it('restricts friends-only profiles for non-friends without leaking emblems', async () => {
    const service = createAchievementsService(fakeRepository({ privacy: 'friends' }));
    await service.setHighlights('owner', ['primeiro-pulso']);
    const profile = await service.getProfile('viewer', 'owner');
    expect(profile).toMatchObject({
      displayName: 'Marina Silva',
      school: 'IMIP',
      restricted: true,
      specialty: null,
      memberSince: null,
      unlockedCount: 0,
      highlights: [],
    });
    expect(JSON.stringify(profile)).not.toContain('@');
    expect(JSON.stringify(profile)).not.toContain('/emblemas/');
  });

  it('hides private profiles from everyone but the owner', async () => {
    const service = createAchievementsService(fakeRepository({ privacy: 'private' }));
    expect(await service.getProfile('viewer', 'owner')).toBeNull();
    const own = await service.getProfile('owner', 'owner');
    expect(own).toMatchObject({
      isSelf: true,
      restricted: false,
      privacy: 'private',
      storedDisplayName: null,
    });
  });

  it('shows the full profile to friends with specialty and member since', async () => {
    const service = createAchievementsService(
      fakeRepository({ privacy: 'friends', friends: true }),
    );
    await service.setHighlights('owner', ['primeiro-pulso']);
    const profile = await service.getProfile('viewer', 'owner');
    expect(profile).toMatchObject({
      restricted: false,
      school: 'IMIP',
      specialty: 'Pediatria',
      memberSince: '2026-11-10T12:00:00.000Z',
    });
    expect(profile?.highlights).toHaveLength(1);
  });
});
