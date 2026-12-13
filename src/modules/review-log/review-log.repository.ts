import { and, asc, count, desc, eq, gte } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import { reviewLog } from '@/db/schema';

export type ReviewOrigin = 'planned' | 'free';

export interface ReviewLogRow {
  id: string;
  userId: string;
  subjectId: string;
  logicalDay: string;
  correctCount: number;
  origin: ReviewOrigin;
  idempotencyKey: string;
  createdAt: Date;
}

export interface NewReview {
  userId: string;
  subjectId: string;
  logicalDay: string;
  correctCount: number;
  origin: ReviewOrigin;
  idempotencyKey: string;
}

export interface ReviewLogRepository {
  findByIdempotencyKey(userId: string, idempotencyKey: string): Promise<ReviewLogRow | null>;
  /** Append-only insert; idempotent on (user_id, idempotency_key). Returns the row. */
  insert(review: NewReview): Promise<{ row: ReviewLogRow; created: boolean }>;
  existsForDay(userId: string, logicalDay: string): Promise<boolean>;
  countByDaySince(userId: string, fromDay: string): Promise<{ logicalDay: string; count: number }[]>;
  listBySubject(userId: string, subjectId: string): Promise<ReviewLogRow[]>;
  findLastOfDay(userId: string, logicalDay: string): Promise<ReviewLogRow | null>;
  deleteById(id: string): Promise<void>;
}

function mapRow(row: typeof reviewLog.$inferSelect): ReviewLogRow {
  return {
    id: row.id,
    userId: row.userId,
    subjectId: row.subjectId,
    logicalDay: row.logicalDay,
    correctCount: row.correctCount,
    origin: row.origin,
    idempotencyKey: row.idempotencyKey,
    createdAt: row.createdAt,
  };
}

export function createReviewLogRepository(exec: Executor): ReviewLogRepository {
  const findByIdempotencyKey: ReviewLogRepository['findByIdempotencyKey'] = async (
    userId,
    idempotencyKey,
  ) => {
    const rows = await exec
      .select()
      .from(reviewLog)
      .where(and(eq(reviewLog.userId, userId), eq(reviewLog.idempotencyKey, idempotencyKey)))
      .limit(1);
    return rows[0] ? mapRow(rows[0]) : null;
  };

  return {
    findByIdempotencyKey,

    async insert(review) {
      const inserted = await exec
        .insert(reviewLog)
        .values(review)
        .onConflictDoNothing({ target: [reviewLog.userId, reviewLog.idempotencyKey] })
        .returning();

      if (inserted[0]) return { row: mapRow(inserted[0]), created: true };

      // Conflict: the key already exists — return the stored review unchanged.
      const existing = await findByIdempotencyKey(review.userId, review.idempotencyKey);
      if (!existing) {
        throw new Error('review insert conflicted but existing row was not found');
      }
      return { row: existing, created: false };
    },

    async existsForDay(userId, logicalDay) {
      const rows = await exec
        .select({ id: reviewLog.id })
        .from(reviewLog)
        .where(and(eq(reviewLog.userId, userId), eq(reviewLog.logicalDay, logicalDay)))
        .limit(1);
      return rows.length > 0;
    },

    async countByDaySince(userId, fromDay) {
      const rows = await exec
        .select({ logicalDay: reviewLog.logicalDay, count: count() })
        .from(reviewLog)
        .where(and(eq(reviewLog.userId, userId), gte(reviewLog.logicalDay, fromDay)))
        .groupBy(reviewLog.logicalDay);
      return rows.map((row) => ({ logicalDay: row.logicalDay, count: Number(row.count) }));
    },

    async listBySubject(userId, subjectId) {
      const rows = await exec
        .select()
        .from(reviewLog)
        .where(and(eq(reviewLog.userId, userId), eq(reviewLog.subjectId, subjectId)))
        .orderBy(asc(reviewLog.createdAt));
      return rows.map(mapRow);
    },

    async findLastOfDay(userId, logicalDay) {
      const rows = await exec
        .select()
        .from(reviewLog)
        .where(and(eq(reviewLog.userId, userId), eq(reviewLog.logicalDay, logicalDay)))
        .orderBy(desc(reviewLog.createdAt))
        .limit(1);
      return rows[0] ? mapRow(rows[0]) : null;
    },

    async deleteById(id) {
      await exec.delete(reviewLog).where(eq(reviewLog.id, id));
    },
  };
}
