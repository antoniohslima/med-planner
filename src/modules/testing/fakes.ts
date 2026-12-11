/**
 * In-memory fakes implementing the repository/service ports, for unit-testing
 * module logic without a database. Not a test file (excluded from the vitest
 * glob) — imported by tests under each module's __tests__ directory.
 */
import { randomUUID } from 'node:crypto';

import type {
  DayPlanService,
  DayPlanView,
} from '@/modules/day-plan/day-plan.service';
import type {
  NewReview,
  ReviewLogRepository,
  ReviewLogRow,
} from '@/modules/review-log/review-log.repository';
import type {
  DayLedgerRow,
  StreakRepository,
  StreakStateRow,
} from '@/modules/streak/streak.repository';
import type { PlanItemRow, PlanItemStatus } from '@/modules/day-plan/day-plan.repository';
import type {
  SubjectProgressRepository,
  SubjectProgressRow,
} from '@/modules/subject-progress/subject-progress.repository';

export interface FakeStreakRepository extends StreakRepository {
  states: Map<string, StreakStateRow>;
  ledgers: Map<string, DayLedgerRow>;
}

const ledgerKey = (userId: string, day: string) => `${userId}|${day}`;

export function makeFakeStreakRepository(): FakeStreakRepository {
  const states = new Map<string, StreakStateRow>();
  const ledgers = new Map<string, DayLedgerRow>();
  return {
    states,
    ledgers,
    async getState(userId) {
      const state = states.get(userId);
      return state ? { ...state } : null;
    },
    async upsertState(state) {
      states.set(state.userId, { ...state });
    },
    async getLedger(userId, day) {
      const entry = ledgers.get(ledgerKey(userId, day));
      return entry ? { ...entry } : null;
    },
    async insertLedger(entry) {
      const key = ledgerKey(entry.userId, entry.logicalDay);
      if (!ledgers.has(key)) ledgers.set(key, { ...entry });
    },
    async setLedgerGoalMet(userId, day, goalMet) {
      const entry = ledgers.get(ledgerKey(userId, day));
      if (entry) entry.goalMet = goalMet;
    },
    async deleteLedger(userId, day) {
      ledgers.delete(ledgerKey(userId, day));
    },
  };
}

export interface FakeReviewLogRepository extends ReviewLogRepository {
  rows: ReviewLogRow[];
}

export function makeFakeReviewLogRepository(): FakeReviewLogRepository {
  const rows: ReviewLogRow[] = [];
  let sequence = 0;

  const find = (userId: string, key: string) =>
    rows.find((row) => row.userId === userId && row.idempotencyKey === key) ?? null;

  return {
    rows,
    async findByIdempotencyKey(userId, key) {
      const row = find(userId, key);
      return row ? { ...row } : null;
    },
    async insert(review: NewReview) {
      const existing = find(review.userId, review.idempotencyKey);
      if (existing) return { row: { ...existing }, created: false };
      const row: ReviewLogRow = {
        id: randomUUID(),
        ...review,
        createdAt: new Date(Date.now() + sequence++),
      };
      rows.push(row);
      return { row: { ...row }, created: true };
    },
    async existsForDay(userId, day) {
      return rows.some((row) => row.userId === userId && row.logicalDay === day);
    },
    async listBySubject(userId, subjectId) {
      return rows
        .filter((row) => row.userId === userId && row.subjectId === subjectId)
        .map((row) => ({ ...row }));
    },
    async findLastOfDay(userId, day) {
      const matching = rows.filter((row) => row.userId === userId && row.logicalDay === day);
      const last = matching.at(-1);
      return last ? { ...last } : null;
    },
    async deleteById(id) {
      const index = rows.findIndex((row) => row.id === id);
      if (index >= 0) rows.splice(index, 1);
    },
  };
}

export function makeFakeSubjectProgressRepository(): SubjectProgressRepository {
  const store = new Map<string, SubjectProgressRow>();
  const key = (userId: string, subjectId: string) => `${userId}|${subjectId}`;
  return {
    async get(userId, subjectId) {
      const row = store.get(key(userId, subjectId));
      return row ? { ...row } : null;
    },
    async getForSubjects(userId, subjectIds) {
      return subjectIds
        .map((id) => store.get(key(userId, id)))
        .filter((row): row is SubjectProgressRow => row !== undefined)
        .map((row) => ({ ...row }));
    },
    async upsert(row) {
      store.set(key(row.userId, row.subjectId), { ...row });
    },
  };
}

/**
 * A day-plan service backed by a fixed set of plan items. Only the methods
 * `registerBlock`/`undoLastReview` use are functional; the rest throw.
 */
export function makeFakeDayPlanService(seed: {
  planId: string;
  logicalDay: string;
  items: PlanItemRow[];
}): DayPlanService {
  const items = seed.items.map((item) => ({ ...item }));
  const notImplemented = (name: string) => () => {
    throw new Error(`FakeDayPlanService.${name} not implemented`);
  };
  return {
    buildSnapshot: notImplemented('buildSnapshot') as DayPlanService['buildSnapshot'],
    openDay: notImplemented('openDay') as DayPlanService['openDay'],
    getPlanView: notImplemented('getPlanView') as DayPlanService['getPlanView'],
    async getItemsForDay(_userId, logicalDay) {
      if (logicalDay !== seed.logicalDay) return null;
      return { planId: seed.planId, items: items.map((item) => ({ ...item })) };
    },
    async setItemStatus(itemId, status: PlanItemStatus) {
      const item = items.find((candidate) => candidate.id === itemId);
      if (item) item.status = status;
    },
    async updateItemStatus(_userId, itemId, status: PlanItemStatus) {
      const item = items.find((candidate) => candidate.id === itemId);
      if (!item) return false;
      item.status = status;
      return true;
    },
    addSubjectToDay: notImplemented('addSubjectToDay') as DayPlanService['addSubjectToDay'],
  } satisfies DayPlanService;
}

/** Convenience: an empty day-plan view for assertions. */
export const emptyDayPlanView = (planId: string, logicalDay: string): DayPlanView => ({
  planId,
  logicalDay,
  items: [],
  totalBlocks: 0,
  doneBlocks: 0,
  pendingBlocks: 0,
  complete: false,
  newQuestions: 0,
  reviewQuestions: 0,
  newDoneQuestions: 0,
  reviewDoneQuestions: 0,
});
