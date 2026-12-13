import { and, asc, desc, eq, or } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import {
  achievementHighlight,
  achievementUnlock,
  catalogNode,
  catalogVersion,
  friendship,
  question,
  questionAttempt,
  studyGoal,
  user,
  userProfile,
} from '@/db/schema';

export interface AchievementAttemptRow {
  questionId: string;
  subjectId: string;
  sessionId: string | null;
  correct: boolean;
  metacognition: string | null;
  nextReviewDay: string | null;
  createdAt: Date;
}

export interface AchievementQuestionRow {
  id: string;
  subjectId: string;
  status: string;
  process: string | null;
}

export interface AchievementCatalogNodeRow {
  id: string;
  parentId: string | null;
  name: string | null;
}

export interface AchievementUnlockRow {
  achievementId: string;
  unlockedAt: Date;
}

export interface AchievementUserRow {
  id: string;
  email: string;
  timezone: string;
  createdAt: Date;
}

export interface ProfileSettingsRow {
  displayName: string | null;
  school: string | null;
  privacy: 'public' | 'friends' | 'private';
}

export interface AchievementsRepository {
  getUser(userId: string): Promise<AchievementUserRow | null>;
  listAttempts(userId: string): Promise<AchievementAttemptRow[]>;
  listQuestions(): Promise<AchievementQuestionRow[]>;
  listCatalogNodes(): Promise<AchievementCatalogNodeRow[]>;
  listUnlocks(userId: string): Promise<AchievementUnlockRow[]>;
  insertUnlocks(userId: string, achievementIds: string[]): Promise<void>;
  listHighlights(userId: string): Promise<string[]>;
  replaceHighlights(userId: string, achievementIds: string[]): Promise<void>;
  getProfileSettings(userId: string): Promise<ProfileSettingsRow | null>;
  getSpecialty(userId: string): Promise<string | null>;
  areFriends(firstId: string, secondId: string): Promise<boolean>;
}

export function createAchievementsRepository(exec: Executor): AchievementsRepository {
  return {
    async getUser(userId) {
      const rows = await exec
        .select({ id: user.id, email: user.email, timezone: user.timezone, createdAt: user.createdAt })
        .from(user)
        .where(eq(user.id, userId))
        .limit(1);
      return rows[0] ?? null;
    },

    async listAttempts(userId) {
      return exec
        .select({
          questionId: questionAttempt.questionId,
          subjectId: questionAttempt.subjectId,
          sessionId: questionAttempt.sessionId,
          correct: questionAttempt.correct,
          metacognition: questionAttempt.metacognition,
          nextReviewDay: questionAttempt.nextReviewDay,
          createdAt: questionAttempt.createdAt,
        })
        .from(questionAttempt)
        .where(eq(questionAttempt.userId, userId))
        .orderBy(asc(questionAttempt.createdAt));
    },

    async listQuestions() {
      return exec
        .select({
          id: question.id,
          subjectId: question.subjectId,
          status: question.status,
          process: question.institution,
        })
        .from(question);
    },

    async listCatalogNodes() {
      const versions = await exec
        .select({ number: catalogVersion.number })
        .from(catalogVersion)
        .orderBy(desc(catalogVersion.number))
        .limit(1);
      const version = versions[0]?.number;
      if (version === undefined) return [];
      return exec
        .select({
          id: catalogNode.id,
          parentId: catalogNode.parentId,
          name: catalogNode.name,
        })
        .from(catalogNode)
        .where(eq(catalogNode.catalogVersion, version));
    },

    async listUnlocks(userId) {
      return exec
        .select({
          achievementId: achievementUnlock.achievementId,
          unlockedAt: achievementUnlock.unlockedAt,
        })
        .from(achievementUnlock)
        .where(eq(achievementUnlock.userId, userId));
    },

    async insertUnlocks(userId, achievementIds) {
      if (achievementIds.length === 0) return;
      await exec
        .insert(achievementUnlock)
        .values(achievementIds.map((achievementId) => ({ userId, achievementId })))
        .onConflictDoNothing();
    },

    async listHighlights(userId) {
      const rows = await exec
        .select({ achievementId: achievementHighlight.achievementId })
        .from(achievementHighlight)
        .where(eq(achievementHighlight.userId, userId))
        .orderBy(asc(achievementHighlight.position));
      return rows.map((row) => row.achievementId);
    },

    async replaceHighlights(userId, achievementIds) {
      await exec
        .delete(achievementHighlight)
        .where(eq(achievementHighlight.userId, userId));
      if (achievementIds.length === 0) return;
      await exec.insert(achievementHighlight).values(
        achievementIds.map((achievementId, position) => ({
          userId,
          achievementId,
          position,
        })),
      );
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

    async getSpecialty(userId) {
      const rows = await exec
        .select({ specialty: studyGoal.specialty })
        .from(studyGoal)
        .where(eq(studyGoal.userId, userId))
        .limit(1);
      return rows[0]?.specialty ?? null;
    },

    async areFriends(firstId, secondId) {
      const rows = await exec
        .select({ status: friendship.status })
        .from(friendship)
        .where(
          and(
            eq(friendship.status, 'accepted'),
            or(
              and(
                eq(friendship.requesterId, firstId),
                eq(friendship.addresseeId, secondId),
              ),
              and(
                eq(friendship.requesterId, secondId),
                eq(friendship.addresseeId, firstId),
              ),
            ),
          ),
        )
        .limit(1);
      return rows.length > 0;
    },
  };
}
