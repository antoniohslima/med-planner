import type { ActiveSetEntry, ActiveSetRepository } from './active-set.repository';

export interface ActiveSetService {
  listActive(userId: string): Promise<ActiveSetEntry[]>;
  markSubject(userId: string, subjectId: string, active: boolean): Promise<void>;
  addMany(userId: string, entries: { subjectId: string; entryDay: string }[]): Promise<void>;
}

export function createActiveSetService(repository: ActiveSetRepository): ActiveSetService {
  return {
    listActive(userId) {
      return repository.listActive(userId);
    },
    markSubject(userId, subjectId, active) {
      return repository.setActive(userId, subjectId, active);
    },
    addMany(userId, entries) {
      return repository.addMany(userId, entries);
    },
  };
}
