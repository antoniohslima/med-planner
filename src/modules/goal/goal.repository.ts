import { eq } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import { studyGoal } from '@/db/schema';

export interface GoalInstitution {
  state: string;
  name: string;
  sigla: string;
  board: string | null;
  process: string | null;
}

export interface StudyGoalRow {
  userId: string;
  specialty: string | null;
  institutions: GoalInstitution[];
  boards: string[];
  examDate: string | null;
  configured: boolean;
}

export interface GoalRepository {
  getGoal(userId: string): Promise<StudyGoalRow | null>;
  upsertGoal(userId: string, row: Omit<StudyGoalRow, 'userId'>): Promise<void>;
}

function parseInstitutions(value: unknown): GoalInstitution[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (entry): entry is Record<string, unknown> =>
        typeof entry === 'object' && entry !== null,
    )
    .map((entry) => ({
      state: typeof entry.state === 'string' ? entry.state : '',
      name: typeof entry.name === 'string' ? entry.name : '',
      sigla: typeof entry.sigla === 'string' ? entry.sigla : '',
      board: typeof entry.board === 'string' ? entry.board : null,
      process: typeof entry.process === 'string' ? entry.process : null,
    }))
    .filter((entry) => entry.sigla.length > 0 && entry.name.length > 0);
}

export function createGoalRepository(exec: Executor): GoalRepository {
  return {
    async getGoal(userId) {
      const rows = await exec
        .select()
        .from(studyGoal)
        .where(eq(studyGoal.userId, userId))
        .limit(1);
      const row = rows[0];
      if (!row) return null;
      return {
        userId: row.userId,
        specialty: row.specialty,
        institutions: parseInstitutions(row.institutions),
        boards: row.boards ?? [],
        examDate: row.examDate,
        configured: row.configured,
      };
    },

    async upsertGoal(userId, input) {
      await exec
        .insert(studyGoal)
        .values({
          userId,
          specialty: input.specialty,
          institutions: input.institutions,
          boards: input.boards,
          examDate: input.examDate,
          configured: input.configured,
        })
        .onConflictDoUpdate({
          target: studyGoal.userId,
          set: {
            specialty: input.specialty,
            institutions: input.institutions,
            boards: input.boards,
            examDate: input.examDate,
            configured: input.configured,
            updatedAt: new Date(),
          },
        });
    },
  };
}
