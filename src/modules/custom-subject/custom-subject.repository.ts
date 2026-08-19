import { and, eq } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import { customSubject } from '@/db/schema';

export interface CustomSubjectRow {
  id: string;
  userId: string;
  name: string;
  createdAt: Date;
}

export interface CustomSubjectRepository {
  list(userId: string): Promise<CustomSubjectRow[]>;
  insert(row: { id: string; userId: string; name: string }): Promise<CustomSubjectRow>;
  delete(id: string, userId: string): Promise<void>;
}

export function createCustomSubjectRepository(exec: Executor): CustomSubjectRepository {
  return {
    async list(userId) {
      return exec.select().from(customSubject).where(eq(customSubject.userId, userId));
    },
    async insert(row) {
      const [inserted] = await exec.insert(customSubject).values(row).returning();
      return inserted;
    },
    async delete(id, userId) {
      await exec
        .delete(customSubject)
        .where(and(eq(customSubject.id, id), eq(customSubject.userId, userId)));
    },
  };
}
