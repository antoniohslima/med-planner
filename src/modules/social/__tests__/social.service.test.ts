import { describe, expect, it } from 'vitest';

import type {
  FriendshipRow,
  ProfileSettingsRow,
  SocialRepository,
  SocialUserRow,
} from '../social.repository';
import { createSocialService, SocialValidationError } from '../social.service';

const USERS: SocialUserRow[] = [
  { id: 'pedro', email: 'pedro.luna@example.com', createdAt: new Date('2026-11-01T12:00:00Z') },
  { id: 'marina', email: 'marina.silva@example.com', createdAt: new Date('2026-11-05T12:00:00Z') },
  { id: 'rafael', email: 'rafael.torres@example.com', createdAt: new Date('2026-11-08T12:00:00Z') },
  { id: 'julia', email: 'julia.freitas@example.com', createdAt: new Date('2026-11-09T12:00:00Z') },
];

function fakeRepository(): SocialRepository & {
  settings: Map<string, ProfileSettingsRow>;
  friendships: FriendshipRow[];
} {
  const settings = new Map<string, ProfileSettingsRow>([
    ['pedro', { displayName: 'Pedro Luna', school: 'FPS', privacy: 'friends' }],
    ['marina', { displayName: 'Marina S.', school: 'IMIP', privacy: 'friends' }],
    ['rafael', { displayName: 'Rafael T.', school: 'FPS', privacy: 'public' }],
    ['julia', { displayName: 'Júlia F.', school: 'UFPE', privacy: 'private' }],
  ]);
  const friendships: FriendshipRow[] = [];
  return {
    settings,
    friendships,
    async getUser(userId) {
      return USERS.find((entry) => entry.id === userId) ?? null;
    },
    async listUsers() {
      return USERS;
    },
    async getProfileSettings(userId) {
      return settings.get(userId) ?? null;
    },
    async listProfileSettings(userIds) {
      const result = new Map<string, ProfileSettingsRow>();
      for (const id of userIds) {
        const row = settings.get(id);
        if (row) result.set(id, row);
      }
      return result;
    },
    async upsertProfileSettings(userId, next) {
      settings.set(userId, next);
    },
    async getSpecialty() {
      return null;
    },
    async listSpecialties(userIds) {
      return new Map(userIds.map((id) => [id, id === 'marina' ? 'Pediatria' : null]));
    },
    async listUnlockCounts(userIds) {
      return new Map(userIds.map((id) => [id, id === 'marina' ? 14 : 3]));
    },
    async listFriendships(userId) {
      return friendships.filter(
        (row) => row.requesterId === userId || row.addresseeId === userId,
      );
    },
    async insertFriendship(requesterId, addresseeId) {
      friendships.push({
        requesterId,
        addresseeId,
        status: 'pending',
        createdAt: new Date(),
      });
    },
    async acceptFriendship(requesterId, addresseeId) {
      const row = friendships.find(
        (entry) => entry.requesterId === requesterId && entry.addresseeId === addresseeId,
      );
      if (row) row.status = 'accepted';
    },
    async deleteFriendship(requesterId, addresseeId) {
      const index = friendships.findIndex(
        (entry) => entry.requesterId === requesterId && entry.addresseeId === addresseeId,
      );
      if (index >= 0) friendships.splice(index, 1);
    },
    async deleteFriendshipPair(userA, userB) {
      for (let index = friendships.length - 1; index >= 0; index -= 1) {
        const entry = friendships[index];
        if (
          (entry.requesterId === userA && entry.addresseeId === userB) ||
          (entry.requesterId === userB && entry.addresseeId === userA)
        ) {
          friendships.splice(index, 1);
        }
      }
    },
  };
}

describe('social service', () => {
  it('search hides private profiles and limits friends-only cards to name and school', async () => {
    const service = createSocialService(fakeRepository());
    const bySchool = await service.searchStudents('pedro', 'fps');
    expect(bySchool.map((card) => card.userId)).toEqual(['rafael']);
    expect(bySchool[0]).toMatchObject({ specialty: null, unlockedCount: 3 });

    const marina = await service.searchStudents('pedro', 'marina');
    expect(marina).toHaveLength(1);
    expect(marina[0]).toMatchObject({
      displayName: 'Marina S.',
      school: 'IMIP',
      specialty: null,
      unlockedCount: null,
      relationship: 'none',
    });

    const julia = await service.searchStudents('pedro', 'julia');
    expect(julia).toEqual([]);
    const ufpe = await service.searchStudents('pedro', 'ufpe');
    expect(ufpe).toEqual([]);
  });

  it('runs the full friendship cycle: request, accept, list, remove', async () => {
    const service = createSocialService(fakeRepository());
    const sent = await service.requestFriend('pedro', 'marina');
    expect(sent.sent.map((card) => card.userId)).toEqual(['marina']);

    await expect(service.requestFriend('pedro', 'marina')).rejects.toBeInstanceOf(
      SocialValidationError,
    );
    await expect(service.requestFriend('marina', 'pedro')).rejects.toBeInstanceOf(
      SocialValidationError,
    );

    const received = await service.getSocial('marina');
    expect(received.received.map((card) => card.userId)).toEqual(['pedro']);

    const accepted = await service.respondToRequest('marina', 'pedro', true);
    expect(accepted.friends.map((card) => card.userId)).toEqual(['pedro']);
    expect(accepted.friends[0]).toMatchObject({ school: 'FPS' });

    const pedroView = await service.getSocial('pedro');
    expect(pedroView.friends[0]).toMatchObject({
      userId: 'marina',
      specialty: 'Pediatria',
      unlockedCount: 14,
    });

    const removed = await service.removeFriend('pedro', 'marina');
    expect(removed.friends).toEqual([]);
  });

  it('removing a friend also deletes a leftover reverse request from a simultaneous send', async () => {
    const repository = fakeRepository();
    const service = createSocialService(repository);
    // Simulates two requests that raced past the relationship check.
    await repository.insertFriendship('pedro', 'marina');
    await repository.insertFriendship('marina', 'pedro');
    await service.respondToRequest('marina', 'pedro', true);

    await service.removeFriend('marina', 'pedro');

    expect(repository.friendships).toEqual([]);
    const pedroView = await service.getSocial('pedro');
    expect(pedroView.received).toEqual([]);
    expect(pedroView.friends).toEqual([]);
  });

  it('decline and cancel free the pair for a future request', async () => {
    const service = createSocialService(fakeRepository());
    await service.requestFriend('pedro', 'rafael');
    const cancelled = await service.cancelRequest('pedro', 'rafael');
    expect(cancelled.sent).toEqual([]);

    await service.requestFriend('pedro', 'rafael');
    const declined = await service.respondToRequest('rafael', 'pedro', false);
    expect(declined.received).toEqual([]);

    const again = await service.requestFriend('pedro', 'rafael');
    expect(again.sent.map((card) => card.userId)).toEqual(['rafael']);
  });

  it('rejects adding self, private students and unknown students', async () => {
    const service = createSocialService(fakeRepository());
    await expect(service.requestFriend('pedro', 'pedro')).rejects.toBeInstanceOf(
      SocialValidationError,
    );
    await expect(service.requestFriend('pedro', 'julia')).rejects.toBeInstanceOf(
      SocialValidationError,
    );
    await expect(service.requestFriend('pedro', 'ninguem')).rejects.toBeInstanceOf(
      SocialValidationError,
    );
  });

  it('updates profile settings with validation and friends-only default', async () => {
    const repository = fakeRepository();
    repository.settings.delete('pedro');
    const service = createSocialService(repository);
    expect(await service.getSettings('pedro')).toMatchObject({
      displayName: 'Pedro Luna',
      privacy: 'friends',
    });
    const updated = await service.updateSettings('pedro', {
      displayName: 'Pedro L.',
      school: 'FPS — Recife',
      privacy: 'private',
    });
    expect(updated).toEqual({
      displayName: 'Pedro L.',
      school: 'FPS — Recife',
      privacy: 'private',
    });
    await expect(
      service.updateSettings('pedro', { displayName: 'x'.repeat(61) }),
    ).rejects.toBeInstanceOf(SocialValidationError);
  });
});
