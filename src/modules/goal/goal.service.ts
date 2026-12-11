import type { GoalInstitution, GoalRepository, StudyGoalRow } from './goal.repository';

export type StudyGoal = StudyGoalRow;

export interface GoalInput {
  specialty: string;
  institutions: GoalInstitution[];
  examDate?: string | null;
}

export interface GoalService {
  getGoal(userId: string): Promise<StudyGoal | null>;
  saveGoal(userId: string, input: GoalInput): Promise<StudyGoal>;
}

const MAX_INSTITUTIONS = 5;

/** Input the service rejects (blank specialty, no usable institution). Routes map it to 422. */
export class GoalValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GoalValidationError';
  }
}

export function createGoalService(repository: GoalRepository): GoalService {
  return {
    getGoal(userId) {
      return repository.getGoal(userId);
    },

    async saveGoal(userId, input) {
      const specialty = input.specialty.trim();
      if (specialty.length === 0) {
        throw new GoalValidationError('specialty_required');
      }
      const institutions = input.institutions
        .filter((entry) => entry.sigla.trim().length > 0 && entry.name.trim().length > 0)
        .slice(0, MAX_INSTITUTIONS)
        .map((entry) => ({
          state: entry.state.trim(),
          name: entry.name.trim(),
          sigla: entry.sigla.trim(),
          board: entry.board?.trim() ? entry.board.trim() : null,
          process: entry.process?.trim() ? entry.process.trim() : null,
        }));
      if (institutions.length === 0) {
        throw new GoalValidationError('institution_required');
      }
      const boards = [...new Set(institutions.map((entry) => entry.board).filter((board): board is string => board !== null))];
      const existing = input.examDate === undefined ? await repository.getGoal(userId) : null;
      const row: Omit<StudyGoalRow, 'userId'> = {
        specialty,
        institutions,
        boards,
        examDate: input.examDate !== undefined ? input.examDate : (existing?.examDate ?? null),
        configured: true,
      };
      await repository.upsertGoal(userId, row);
      return { userId, ...row };
    },
  };
}
