import { resolveDisplayName } from '@/shared/display-name';

import type {
  FriendshipRow,
  ProfilePrivacy,
  ProfileSettingsRow,
  SocialRepository,
  SocialUserRow,
} from './social.repository';

export class SocialValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SocialValidationError';
  }
}

export type Relationship = 'none' | 'pending_sent' | 'pending_received' | 'friends';

export interface PersonCard {
  userId: string;
  displayName: string;
  school: string | null;
  specialty: string | null;
  unlockedCount: number | null;
  relationship: Relationship;
}

export interface SocialView {
  friends: PersonCard[];
  received: PersonCard[];
  sent: PersonCard[];
}

export interface ProfileSettingsView {
  displayName: string;
  school: string | null;
  privacy: ProfilePrivacy;
}

export interface SocialService {
  getSocial(viewerId: string): Promise<SocialView>;
  searchStudents(viewerId: string, query: string): Promise<PersonCard[]>;
  requestFriend(viewerId: string, targetId: string): Promise<SocialView>;
  respondToRequest(viewerId: string, requesterId: string, accept: boolean): Promise<SocialView>;
  cancelRequest(viewerId: string, addresseeId: string): Promise<SocialView>;
  removeFriend(viewerId: string, otherId: string): Promise<SocialView>;
  getSettings(viewerId: string): Promise<ProfileSettingsView>;
  updateSettings(
    viewerId: string,
    input: { displayName?: string | null; school?: string | null; privacy?: ProfilePrivacy },
  ): Promise<ProfileSettingsView>;
}

const PRIVACIES: ProfilePrivacy[] = ['public', 'friends', 'private'];

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

function relationshipWith(
  viewerId: string,
  otherId: string,
  friendships: FriendshipRow[],
): { relationship: Relationship; row: FriendshipRow | null } {
  const row =
    friendships.find(
      (entry) =>
        (entry.requesterId === viewerId && entry.addresseeId === otherId) ||
        (entry.requesterId === otherId && entry.addresseeId === viewerId),
    ) ?? null;
  if (!row) return { relationship: 'none', row: null };
  if (row.status === 'accepted') return { relationship: 'friends', row };
  return {
    relationship: row.requesterId === viewerId ? 'pending_sent' : 'pending_received',
    row,
  };
}

export function createSocialService(repository: SocialRepository): SocialService {
  async function cards(
    viewerId: string,
    users: SocialUserRow[],
    friendships: FriendshipRow[],
  ): Promise<PersonCard[]> {
    const ids = users.map((entry) => entry.id);
    const [settings, specialties, unlockCounts] = await Promise.all([
      repository.listProfileSettings(ids),
      repository.listSpecialties(ids),
      repository.listUnlockCounts(ids),
    ]);
    const result: PersonCard[] = [];
    for (const entry of users) {
      if (entry.id === viewerId) continue;
      const profile: ProfileSettingsRow = settings.get(entry.id) ?? {
        displayName: null,
        school: null,
        privacy: 'friends',
      };
      const { relationship } = relationshipWith(viewerId, entry.id, friendships);
      if (profile.privacy === 'private' && relationship !== 'friends') continue;
      const fullView = profile.privacy === 'public' || relationship === 'friends';
      result.push({
        userId: entry.id,
        displayName: resolveDisplayName(profile.displayName, entry.email),
        school: profile.school,
        specialty: fullView ? (specialties.get(entry.id) ?? null) : null,
        unlockedCount: fullView ? (unlockCounts.get(entry.id) ?? 0) : null,
        relationship,
      });
    }
    return result.sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR'));
  }

  async function socialView(viewerId: string): Promise<SocialView> {
    const friendships = await repository.listFriendships(viewerId);
    const otherIds = [
      ...new Set(
        friendships.map((row) =>
          row.requesterId === viewerId ? row.addresseeId : row.requesterId,
        ),
      ),
    ];
    const users = (
      await Promise.all(otherIds.map((id) => repository.getUser(id)))
    ).filter((entry): entry is SocialUserRow => entry !== null);
    const all = await cards(viewerId, users, friendships);
    return {
      friends: all.filter((card) => card.relationship === 'friends'),
      received: all.filter((card) => card.relationship === 'pending_received'),
      sent: all.filter((card) => card.relationship === 'pending_sent'),
    };
  }

  async function settingsView(viewerId: string): Promise<ProfileSettingsView> {
    const [viewer, settings] = await Promise.all([
      repository.getUser(viewerId),
      repository.getProfileSettings(viewerId),
    ]);
    return {
      displayName: resolveDisplayName(settings?.displayName, viewer?.email ?? ''),
      school: settings?.school ?? null,
      privacy: settings?.privacy ?? 'friends',
    };
  }

  return {
    getSocial: socialView,

    async searchStudents(viewerId, query) {
      const term = normalize(query);
      if (term.length < 2) return [];
      const [users, friendships] = await Promise.all([
        repository.listUsers(),
        repository.listFriendships(viewerId),
      ]);
      const settings = await repository.listProfileSettings(users.map((entry) => entry.id));
      const matches = users.filter((entry) => {
        if (entry.id === viewerId) return false;
        const profile = settings.get(entry.id);
        if ((profile?.privacy ?? 'friends') === 'private') return false;
        const name = resolveDisplayName(profile?.displayName, entry.email);
        return (
          normalize(name).includes(term) ||
          (profile?.school ? normalize(profile.school).includes(term) : false)
        );
      });
      return (await cards(viewerId, matches, friendships)).slice(0, 30);
    },

    async requestFriend(viewerId, targetId) {
      if (viewerId === targetId) throw new SocialValidationError('cannot_add_self');
      const target = await repository.getUser(targetId);
      if (!target) throw new SocialValidationError('student_not_found');
      const [settings, friendships] = await Promise.all([
        repository.getProfileSettings(targetId),
        repository.listFriendships(viewerId),
      ]);
      if ((settings?.privacy ?? 'friends') === 'private') {
        throw new SocialValidationError('student_not_found');
      }
      const { relationship } = relationshipWith(viewerId, targetId, friendships);
      if (relationship === 'friends') throw new SocialValidationError('already_friends');
      if (relationship === 'pending_sent') {
        throw new SocialValidationError('request_already_sent');
      }
      if (relationship === 'pending_received') {
        throw new SocialValidationError('request_already_received');
      }
      await repository.insertFriendship(viewerId, targetId);
      return socialView(viewerId);
    },

    async respondToRequest(viewerId, requesterId, accept) {
      const friendships = await repository.listFriendships(viewerId);
      const { relationship } = relationshipWith(viewerId, requesterId, friendships);
      if (relationship !== 'pending_received') {
        throw new SocialValidationError('request_not_found');
      }
      if (accept) await repository.acceptFriendship(requesterId, viewerId);
      else await repository.deleteFriendship(requesterId, viewerId);
      return socialView(viewerId);
    },

    async cancelRequest(viewerId, addresseeId) {
      const friendships = await repository.listFriendships(viewerId);
      const { relationship } = relationshipWith(viewerId, addresseeId, friendships);
      if (relationship !== 'pending_sent') {
        throw new SocialValidationError('request_not_found');
      }
      await repository.deleteFriendship(viewerId, addresseeId);
      return socialView(viewerId);
    },

    async removeFriend(viewerId, otherId) {
      const friendships = await repository.listFriendships(viewerId);
      const { relationship, row } = relationshipWith(viewerId, otherId, friendships);
      if (relationship !== 'friends' || !row) {
        throw new SocialValidationError('friendship_not_found');
      }
      // Two requests sent at the same moment can leave a pending row in the
      // other direction; deleting only the accepted one would let the removed
      // student accept that leftover row and restore the friendship alone.
      await repository.deleteFriendshipPair(viewerId, otherId);
      return socialView(viewerId);
    },

    getSettings: settingsView,

    async updateSettings(viewerId, input) {
      const current = await repository.getProfileSettings(viewerId);
      const displayName =
        input.displayName === undefined
          ? (current?.displayName ?? null)
          : input.displayName?.trim() || null;
      const school =
        input.school === undefined
          ? (current?.school ?? null)
          : input.school?.trim() || null;
      const privacy = input.privacy ?? current?.privacy ?? 'friends';
      if (displayName && displayName.length > 60) {
        throw new SocialValidationError('display_name_too_long');
      }
      if (school && school.length > 80) {
        throw new SocialValidationError('school_too_long');
      }
      if (!PRIVACIES.includes(privacy)) {
        throw new SocialValidationError('invalid_privacy');
      }
      await repository.upsertProfileSettings(viewerId, { displayName, school, privacy });
      return settingsView(viewerId);
    },
  };
}
