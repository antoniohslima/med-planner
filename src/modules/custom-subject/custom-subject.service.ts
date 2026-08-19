import type { CustomSubjectRepository, CustomSubjectRow } from './custom-subject.repository';

export interface CustomSubjectService {
  list(userId: string): Promise<CustomSubjectRow[]>;
  create(userId: string, name: string): Promise<CustomSubjectRow>;
  delete(id: string, userId: string): Promise<void>;
}

export function createCustomSubjectService(repository: CustomSubjectRepository): CustomSubjectService {
  return {
    list: (userId) => repository.list(userId),
    create: (userId, name) => {
      const id = `custom:${crypto.randomUUID()}`;
      return repository.insert({ id, userId, name });
    },
    delete: (id, userId) => repository.delete(id, userId),
  };
}
