import { and, eq } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import { activeSet } from '@/db/schema';

/** One subject in a user's rotation. */
export interface ActiveSetEntry {
  subjectId: string;
  entryDay: string | null;
  active: boolean;
}

export interface ActiveSetRepository {
  listActive(userId: string): Promise<ActiveSetEntry[]>;
  setActive(userId: string, subjectId: string, active: boolean): Promise<void>;
  /** Insert many subjects with staggered entry days; ignore ones already present. */
  addMany(userId: string, entries: { subjectId: string; entryDay: string }[]): Promise<void>;
}

export function createActiveSetRepository(exec: Executor): ActiveSetRepository {
  return {
    async listActive(userId) {
      const rows = await exec
        .select()
        .from(activeSet)
        .where(and(eq(activeSet.userId, userId), eq(activeSet.active, true)));
      return rows.map((row) => ({
        subjectId: row.subjectId,
        entryDay: row.entryDay,
        active: row.active,
      }));
    },

    async setActive(userId, subjectId, active) {
      await exec
        .insert(activeSet)
        .values({ userId, subjectId, active })
        .onConflictDoUpdate({
          target: [activeSet.userId, activeSet.subjectId],
          set: { active },
        });
    },

    async addMany(userId, entries) {
      if (entries.length === 0) return;
      await exec
        .insert(activeSet)
        .values(
          entries.map((entry) => ({
            userId,
            subjectId: entry.subjectId,
            entryDay: entry.entryDay,
            active: true,
          })),
        )
        .onConflictDoNothing({ target: [activeSet.userId, activeSet.subjectId] });
    },
  };
}
