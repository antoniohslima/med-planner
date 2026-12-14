import { and, count, eq, inArray, or } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import {
  achievementUnlock,
  friendship,
  studyGoal,
  user,
  userProfile,
} from '@/db/schema';

export type ProfilePrivacy = 'public' | 'friends' | 'private';

export interface SocialUserRow {
  id: string;
  email: string;
  createdAt: Date;
}

export interface ProfileSettingsRow {
  displayName: string | null;
  school: string | null;
  privacy: ProfilePrivacy;
}

export interface FriendshipRow {
  requesterId: string;
  addresseeId: string;
  status: 'pending' | 'accepted';
  createdAt: Date;
}

export interface SocialRepository {
  getUser(userId: string): Promise<SocialUserRow | null>;
  listUsers(): Promise<SocialUserRow[]>;
  getProfileSettings(userId: string): Promise<ProfileSettingsRow | null>;
  listProfileSettings(userIds: string[]): Promise<Map<string, ProfileSettingsRow>>;
  upsertProfileSettings(userId: string, settings: ProfileSettingsRow): Promise<void>;
  getSpecialty(userId: string): Promise<string | null>;
  listSpecialties(userIds: string[]): Promise<Map<string, string | null>>;
  listUnlockCounts(userIds: string[]): Promise<Map<string, number>>;
  listFriendships(userId: string): Promise<FriendshipRow[]>;
  insertFriendship(requesterId: string, addresseeId: string): Promise<void>;
  acceptFriendship(requesterId: string, addresseeId: string): Promise<void>;
  deleteFriendship(requesterId: string, addresseeId: string): Promise<void>;
  /** Deletes the rows of the pair in both directions. */
  deleteFriendshipPair(userA: string, userB: string): Promise<void>;
}

export function createSocialRepository(exec: Executor): SocialRepository {
  return {
    async getUser(userId) {
      const rows = await exec
        .select({ id: user.id, email: user.email, createdAt: user.createdAt })
        .from(user)
        .where(eq(user.id, userId))
        .limit(1);
      return rows[0] ?? null;
    },

    async listUsers() {
      return exec
        .select({ id: user.id, email: user.email, createdAt: user.createdAt })
        .from(user)
        .limit(500);
    },

    async getProfileSettings(userId) {
      const rows = await exec
        .select({
          displayName: userProfile.displayName,
          school: userProfile.school,
          privacy: userProfile.privacy,
        })
        .from(userProfile)
        .where(eq(userProfile.userId, userId))
        .limit(1);
      return rows[0] ?? null;
    },

    async listProfileSettings(userIds) {
      const result = new Map<string, ProfileSettingsRow>();
      if (userIds.length === 0) return result;
      const rows = await exec
        .select({
          userId: userProfile.userId,
          displayName: userProfile.displayName,
          school: userProfile.school,
          privacy: userProfile.privacy,
        })
        .from(userProfile)
        .where(inArray(userProfile.userId, userIds));
      for (const row of rows) {
        result.set(row.userId, {
          displayName: row.displayName,
          school: row.school,
          privacy: row.privacy,
        });
      }
      return result;
    },

    async upsertProfileSettings(userId, settings) {
      await exec
        .insert(userProfile)
        .values({ userId, ...settings, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: userProfile.userId,
          set: { ...settings, updatedAt: new Date() },
        });
    },

    async getSpecialty(userId) {
      const rows = await exec
        .select({ specialty: studyGoal.specialty })
        .from(studyGoal)
        .where(eq(studyGoal.userId, userId))
        .limit(1);
      return rows[0]?.specialty ?? null;
    },

    async listSpecialties(userIds) {
      const result = new Map<string, string | null>();
      if (userIds.length === 0) return result;
      const rows = await exec
        .select({ userId: studyGoal.userId, specialty: studyGoal.specialty })
        .from(studyGoal)
        .where(inArray(studyGoal.userId, userIds));
      for (const row of rows) result.set(row.userId, row.specialty);
      return result;
    },

    async listUnlockCounts(userIds) {
      const result = new Map<string, number>();
      if (userIds.length === 0) return result;
      const rows = await exec
        .select({ userId: achievementUnlock.userId, total: count() })
        .from(achievementUnlock)
        .where(inArray(achievementUnlock.userId, userIds))
        .groupBy(achievementUnlock.userId);
      for (const row of rows) result.set(row.userId, row.total);
      return result;
    },

    async listFriendships(userId) {
      return exec
        .select({
          requesterId: friendship.requesterId,
          addresseeId: friendship.addresseeId,
          status: friendship.status,
          createdAt: friendship.createdAt,
        })
        .from(friendship)
        .where(or(eq(friendship.requesterId, userId), eq(friendship.addresseeId, userId)));
    },

    async insertFriendship(requesterId, addresseeId) {
      await exec
        .insert(friendship)
        .values({ requesterId, addresseeId, status: 'pending' })
        .onConflictDoNothing();
    },

    async acceptFriendship(requesterId, addresseeId) {
      await exec
        .update(friendship)
        .set({ status: 'accepted', respondedAt: new Date() })
        .where(
          and(
            eq(friendship.requesterId, requesterId),
            eq(friendship.addresseeId, addresseeId),
            eq(friendship.status, 'pending'),
          ),
        );
    },

    async deleteFriendship(requesterId, addresseeId) {
      await exec
        .delete(friendship)
        .where(
          and(
            eq(friendship.requesterId, requesterId),
            eq(friendship.addresseeId, addresseeId),
          ),
        );
    },

    async deleteFriendshipPair(userA, userB) {
      await exec
        .delete(friendship)
        .where(
          or(
            and(eq(friendship.requesterId, userA), eq(friendship.addresseeId, userB)),
            and(eq(friendship.requesterId, userB), eq(friendship.addresseeId, userA)),
          ),
        );
    },
  };
}
