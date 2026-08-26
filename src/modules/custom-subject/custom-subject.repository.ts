import { and, eq } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import { customSubject } from '@/db/schema';

export interface CustomSubjectRow {
  id: string;
  userId: string;
  name: string;
  parentId: string;
  weight: number;
  incidence: number;
  catalogVersion: number;
  createdAt: Date;
}

export interface CustomSubjectInsert {
  id: string;
  userId: string;
  name: string;
  parentId: string;
  weight: number;
  incidence: number;
  catalogVersion: number;
}

export interface CustomSubjectRepository {
  list(userId: string): Promise<CustomSubjectRow[]>;
  insert(row: CustomSubjectInsert): Promise<CustomSubjectRow>;
  delete(id: string, userId: string): Promise<void>;
}

function toRow(row: typeof customSubject.$inferSelect): CustomSubjectRow {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    parentId: row.parentId,
    weight: row.weight,
    incidence: Number(row.incidence),
    catalogVersion: row.catalogVersion,
    createdAt: row.createdAt,
  };
}

export function createCustomSubjectRepository(exec: Executor): CustomSubjectRepository {
  return {
    async list(userId) {
      const rows = await exec.select().from(customSubject).where(eq(customSubject.userId, userId));
      return rows.map(toRow);
    },
    async insert(row) {
      const [inserted] = await exec
        .insert(customSubject)
        .values({
          id: row.id,
          userId: row.userId,
          name: row.name,
          parentId: row.parentId,
          weight: row.weight,
          incidence: String(row.incidence),
          catalogVersion: row.catalogVersion,
        })
        .returning();
      return toRow(inserted);
    },
    async delete(id, userId) {
      await exec
        .delete(customSubject)
        .where(and(eq(customSubject.id, id), eq(customSubject.userId, userId)));
    },
  };
}
