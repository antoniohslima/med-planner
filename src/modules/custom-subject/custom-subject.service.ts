import type { CatalogService } from '@/modules/catalog/catalog.service';

import type { CustomSubjectRepository, CustomSubjectRow } from './custom-subject.repository';

export interface CustomSubjectCreateInput {
  name: string;
  parentId: string;
  weight: number;
  incidence: number;
}

export class CustomSubjectValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CustomSubjectValidationError';
  }
}

export interface CustomSubjectService {
  list(userId: string): Promise<CustomSubjectRow[]>;
  create(userId: string, input: CustomSubjectCreateInput): Promise<CustomSubjectRow>;
  delete(id: string, userId: string): Promise<void>;
}

export interface CustomSubjectDeps {
  repository: CustomSubjectRepository;
  catalog: CatalogService;
}

export function createCustomSubjectService(deps: CustomSubjectDeps): CustomSubjectService {
  const { repository, catalog } = deps;

  return {
    list: (userId) => repository.list(userId),

    async create(userId, input) {
      const name = input.name.trim();
      if (name.length === 0 || name.length > 200) {
        throw new CustomSubjectValidationError('name must be 1–200 characters');
      }
      if (!Number.isInteger(input.weight) || input.weight < 1 || input.weight > 5) {
        throw new CustomSubjectValidationError('weight must be an integer 1..5');
      }
      if (!Number.isFinite(input.incidence) || input.incidence < 0 || input.incidence > 5) {
        throw new CustomSubjectValidationError('incidence must be a number between 0 and 5');
      }

      const version = await catalog.getCurrentVersion();
      if (version === null) {
        throw new CustomSubjectValidationError('no catalog is published yet');
      }
      const intermediates = await catalog.getIntermediateIds(version);
      if (!intermediates.has(input.parentId)) {
        throw new CustomSubjectValidationError('parentId must be an area in the current catalog');
      }

      const id = `custom:${crypto.randomUUID()}`;
      return repository.insert({
        id,
        userId,
        name,
        parentId: input.parentId,
        weight: input.weight,
        incidence: input.incidence,
        catalogVersion: version,
      });
    },

    delete: (id, userId) => repository.delete(id, userId),
  };
}
