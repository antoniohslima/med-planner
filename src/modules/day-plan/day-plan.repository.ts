import { and, eq } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import { dayPlan, planItem } from '@/db/schema';

export type PlanItemStatus = 'pending' | 'done' | 'deferred' | 'discarded';
export type PlanItemOrigin = 'priority' | 'mandatory' | 'manual';

export interface DayPlanRow {
  id: string;
  userId: string;
  logicalDay: string;
  engineVersion: string | null;
  snapshotVersion: number | null;
  snapshotFactors: unknown;
  createdAt: Date;
}

export interface PlanItemRow {
  id: string;
  planId: string;
  subjectId: string;
  blocks: number;
  origin: PlanItemOrigin;
  factors: unknown;
  status: PlanItemStatus;
}

export interface NewDayPlan {
  userId: string;
  logicalDay: string;
  engineVersion: string;
  snapshotVersion: number;
  snapshotFactors: unknown;
}

export interface NewPlanItem {
  planId: string;
  subjectId: string;
  blocks: number;
  origin: PlanItemOrigin;
  factors: unknown;
  status: PlanItemStatus;
}

export interface DayPlanRepository {
  findPlan(userId: string, logicalDay: string): Promise<DayPlanRow | null>;
  getItems(planId: string): Promise<PlanItemRow[]>;
  /** Insert the plan header; idempotent on (user_id, logical_day). */
  insertPlan(plan: NewDayPlan): Promise<{ id: string; created: boolean }>;
  insertItems(items: NewPlanItem[]): Promise<void>;
  /** Remove every item of a plan — used to regenerate a not-yet-started day. */
  deleteItems(planId: string): Promise<void>;
  /** Overwrite the plan header's stored snapshot factors after a regeneration. */
  setSnapshotFactors(planId: string, snapshotFactors: unknown): Promise<void>;
  setItemStatus(itemId: string, status: PlanItemStatus): Promise<void>;
  /** Owner + day for a plan item, for authorization on defer/discard. */
  getItemOwner(itemId: string): Promise<{ userId: string; logicalDay: string; status: PlanItemStatus } | null>;
}

function mapPlan(row: typeof dayPlan.$inferSelect): DayPlanRow {
  return {
    id: row.id,
    userId: row.userId,
    logicalDay: row.logicalDay,
    engineVersion: row.engineVersion,
    snapshotVersion: row.snapshotVersion,
    snapshotFactors: row.snapshotFactors,
    createdAt: row.createdAt,
  };
}

function mapItem(row: typeof planItem.$inferSelect): PlanItemRow {
  return {
    id: row.id,
    planId: row.planId,
    subjectId: row.subjectId,
    blocks: row.blocks ?? 0,
    origin: (row.origin ?? 'priority') as PlanItemOrigin,
    factors: row.factors,
    status: (row.status ?? 'pending') as PlanItemStatus,
  };
}

export function createDayPlanRepository(exec: Executor): DayPlanRepository {
  return {
    async findPlan(userId, logicalDay) {
      const rows = await exec
        .select()
        .from(dayPlan)
        .where(and(eq(dayPlan.userId, userId), eq(dayPlan.logicalDay, logicalDay)))
        .limit(1);
      return rows[0] ? mapPlan(rows[0]) : null;
    },

    async getItems(planId) {
      const rows = await exec.select().from(planItem).where(eq(planItem.planId, planId));
      return rows.map(mapItem);
    },

    async insertPlan(plan) {
      const inserted = await exec
        .insert(dayPlan)
        .values({
          userId: plan.userId,
          logicalDay: plan.logicalDay,
          engineVersion: plan.engineVersion,
          snapshotVersion: plan.snapshotVersion,
          snapshotFactors: plan.snapshotFactors,
        })
        .onConflictDoNothing({ target: [dayPlan.userId, dayPlan.logicalDay] })
        .returning({ id: dayPlan.id });

      if (inserted[0]) return { id: inserted[0].id, created: true };

      const existing = await exec
        .select({ id: dayPlan.id })
        .from(dayPlan)
        .where(and(eq(dayPlan.userId, plan.userId), eq(dayPlan.logicalDay, plan.logicalDay)))
        .limit(1);
      return { id: existing[0].id, created: false };
    },

    async insertItems(items) {
      if (items.length === 0) return;
      await exec.insert(planItem).values(items);
    },

    async deleteItems(planId) {
      await exec.delete(planItem).where(eq(planItem.planId, planId));
    },

    async setSnapshotFactors(planId, snapshotFactors) {
      await exec.update(dayPlan).set({ snapshotFactors }).where(eq(dayPlan.id, planId));
    },

    async setItemStatus(itemId, status) {
      await exec.update(planItem).set({ status }).where(eq(planItem.id, itemId));
    },

    async getItemOwner(itemId) {
      const rows = await exec
        .select({
          userId: dayPlan.userId,
          logicalDay: dayPlan.logicalDay,
          status: planItem.status,
        })
        .from(planItem)
        .innerJoin(dayPlan, eq(planItem.planId, dayPlan.id))
        .where(eq(planItem.id, itemId))
        .limit(1);
      const row = rows[0];
      if (!row) return null;
      return {
        userId: row.userId,
        logicalDay: row.logicalDay,
        status: (row.status ?? 'pending') as PlanItemStatus,
      };
    },
  };
}
