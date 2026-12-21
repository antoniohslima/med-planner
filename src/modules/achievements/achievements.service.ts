import {
  ACHIEVEMENTS,
  ACHIEVEMENT_BY_ID,
  evaluateAchievements,
  type AchievementProgress,
} from '@/engine/achievements';
import { resolveDisplayName } from '@/shared/display-name';
import { toLogicalDay } from '@/shared/logical-clock';

import type { AchievementsRepository } from './achievements.repository';

export class AchievementsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AchievementsValidationError';
  }
}

export interface GalleryAchievement {
  id: string;
  category: string;
  difficulty: string;
  description: string;
  future: boolean;
  unlocked: boolean;
  title: string | null;
  art: string | null;
  current: number;
  target: number;
  unlockedAt: string | null;
  highlighted: boolean;
}

export interface GalleryView {
  achievements: GalleryAchievement[];
  unlockedCount: number;
  totalCount: number;
  highlights: string[];
}

export interface ProfileEmblem {
  id: string;
  title: string;
  description: string;
  difficulty: string;
  art: string;
  viewerCurrent: number;
  viewerTarget: number;
  viewerUnlocked: boolean;
}

export interface ProfileView {
  userId: string;
  displayName: string;
  isSelf: boolean;
  restricted: boolean;
  school: string | null;
  specialty: string | null;
  memberSince: string | null;
  privacy: 'public' | 'friends' | 'private' | null;
  unlockedCount: number;
  highlights: ProfileEmblem[];
}

export interface AchievementsService {
  getGallery(userId: string): Promise<GalleryView>;
  setHighlights(userId: string, achievementIds: string[]): Promise<GalleryView>;
  getProfile(viewerId: string, profileUserId: string): Promise<ProfileView | null>;
}

interface SyncedState {
  progress: Map<string, AchievementProgress>;
  unlockedAt: Map<string, Date>;
}

const LOCAL_PARTS_OPTIONS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
};

function safeTimeZone(timezone: string | null | undefined): string {
  const fallback = 'America/Sao_Paulo';
  if (!timezone) return fallback;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: timezone });
    return timezone;
  } catch {
    // Unknown IANA zone stored for the user: don't let a RangeError break the gallery.
    return fallback;
  }
}

function localParts(
  instant: Date,
  formatter: Intl.DateTimeFormat,
): { day: string; hour: number } {
  const parts = formatter.formatToParts(instant);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '00';
  return {
    day: `${get('year')}-${get('month')}-${get('day')}`,
    hour: Number(get('hour')) % 24,
  };
}

export function createAchievementsService(
  repository: AchievementsRepository,
  now: () => Date = () => new Date(),
): AchievementsService {
  async function sync(userId: string): Promise<SyncedState> {
    const [userRow, attempts, questions, catalogNodes, storedUnlocks] = await Promise.all([
      repository.getUser(userId),
      repository.listAttempts(userId),
      repository.listQuestions(),
      repository.listCatalogNodes(),
      repository.listUnlocks(userId),
    ]);
    const timezone = safeTimeZone(userRow?.timezone);
    const formatter = new Intl.DateTimeFormat('en-CA', { ...LOCAL_PARTS_OPTIONS, timeZone: timezone });

    const latestByQuestion = new Map<string, (typeof attempts)[number]>();
    for (const attempt of attempts) latestByQuestion.set(attempt.questionId, attempt);
    const today = toLogicalDay(now(), timezone);
    const statusByQuestion = new Map(questions.map((question) => [question.id, question.status]));
    const pendingReviews = [...latestByQuestion.values()].filter((attempt) => {
      const status = statusByQuestion.get(attempt.questionId);
      if (status === 'annulled' || status === 'outdated') return false;
      return attempt.nextReviewDay !== null && attempt.nextReviewDay <= today;
    }).length;

    const evaluated = evaluateAchievements({
      attempts: attempts.map((attempt) => {
        const local = localParts(attempt.createdAt, formatter);
        return {
          questionId: attempt.questionId,
          subjectId: attempt.subjectId,
          sessionId: attempt.sessionId,
          correct: attempt.correct,
          metacognition: attempt.metacognition,
          localDay: local.day,
          localHour: local.hour,
          at: attempt.createdAt.toISOString(),
        };
      }),
      questions,
      catalogNodes,
      pendingReviews,
    });

    const unlockedAt = new Map(storedUnlocks.map((row) => [row.achievementId, row.unlockedAt]));
    const newlyUnlocked = evaluated
      .filter((entry) => entry.unlocked && !unlockedAt.has(entry.id))
      .map((entry) => entry.id);
    if (newlyUnlocked.length > 0) {
      await repository.insertUnlocks(userId, newlyUnlocked);
      const at = now();
      for (const id of newlyUnlocked) unlockedAt.set(id, at);
    }

    const progress = new Map(
      evaluated.map((entry) => [
        entry.id,
        unlockedAt.has(entry.id) ? { ...entry, unlocked: true } : entry,
      ]),
    );
    return { progress, unlockedAt };
  }

  async function gallery(userId: string): Promise<GalleryView> {
    const [{ progress, unlockedAt }, highlights] = await Promise.all([
      sync(userId),
      repository.listHighlights(userId),
    ]);
    const highlighted = new Set(highlights);
    const achievements = ACHIEVEMENTS.map((definition) => {
      const entry = progress.get(definition.id)!;
      const unlocked = entry.unlocked;
      return {
        id: definition.id,
        category: definition.category,
        difficulty: definition.difficulty,
        description: definition.description,
        future: definition.future,
        unlocked,
        title: unlocked ? definition.title : null,
        art: unlocked ? definition.art : null,
        current: entry.current,
        target: entry.target,
        unlockedAt: unlockedAt.get(definition.id)?.toISOString() ?? null,
        highlighted: highlighted.has(definition.id),
      };
    });
    return {
      achievements,
      unlockedCount: achievements.filter((entry) => entry.unlocked).length,
      totalCount: achievements.length,
      highlights,
    };
  }

  return {
    getGallery: gallery,

    async setHighlights(userId, achievementIds) {
      const unique = [...new Set(achievementIds)];
      if (unique.length > 8) {
        throw new AchievementsValidationError('max_eight_highlights');
      }
      const { progress } = await sync(userId);
      for (const id of unique) {
        if (!ACHIEVEMENT_BY_ID.has(id) || !progress.get(id)?.unlocked) {
          throw new AchievementsValidationError('highlight_not_unlocked');
        }
      }
      await repository.replaceHighlights(userId, unique);
      return gallery(userId);
    },

    async getProfile(viewerId, profileUserId) {
      const profileUser = await repository.getUser(profileUserId);
      if (!profileUser) return null;
      const isSelf = viewerId === profileUserId;
      const settings = await repository.getProfileSettings(profileUserId);
      const privacy = settings?.privacy ?? 'friends';
      const displayName = resolveDisplayName(settings?.displayName, profileUser.email);
      if (!isSelf && privacy === 'private') return null;
      const friend = isSelf ? false : await repository.areFriends(viewerId, profileUserId);
      if (!isSelf && privacy === 'friends' && !friend) {
        return {
          userId: profileUserId,
          displayName,
          isSelf,
          restricted: true,
          school: settings?.school ?? null,
          specialty: null,
          memberSince: null,
          privacy: null,
          unlockedCount: 0,
          highlights: [],
        };
      }
      const [owner, viewer, highlightIds, specialty] = await Promise.all([
        sync(profileUserId),
        sync(viewerId),
        repository.listHighlights(profileUserId),
        repository.getSpecialty(profileUserId),
      ]);
      const highlights = highlightIds
        .filter((id) => owner.progress.get(id)?.unlocked && ACHIEVEMENT_BY_ID.has(id))
        .map((id) => {
          const definition = ACHIEVEMENT_BY_ID.get(id)!;
          const viewerProgress = viewer.progress.get(id);
          return {
            id,
            title: definition.title,
            description: definition.description,
            difficulty: definition.difficulty,
            art: definition.art,
            viewerCurrent: viewerProgress?.current ?? 0,
            viewerTarget: viewerProgress?.target ?? 0,
            viewerUnlocked: viewerProgress?.unlocked ?? false,
          };
        });
      return {
        userId: profileUserId,
        displayName,
        isSelf,
        restricted: false,
        school: settings?.school ?? null,
        specialty,
        memberSince: profileUser.createdAt.toISOString(),
        privacy: isSelf ? privacy : null,
        unlockedCount: [...owner.progress.values()].filter((entry) => entry.unlocked).length,
        highlights,
      };
    },
  };
}
