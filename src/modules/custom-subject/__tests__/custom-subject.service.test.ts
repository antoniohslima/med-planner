import { describe, expect, it, vi } from 'vitest';

import type { CatalogService } from '@/modules/catalog/catalog.service';

import type { CustomSubjectRepository, CustomSubjectRow } from '../custom-subject.repository';
import {
  CustomSubjectValidationError,
  createCustomSubjectService,
} from '../custom-subject.service';

function makeCatalog(overrides?: Partial<CatalogService>): CatalogService {
  return {
    getCurrentVersion: vi.fn().mockResolvedValue(1),
    getIntermediateIds: vi.fn().mockResolvedValue(new Set(['area-1'])),
    getCatalogTree: vi.fn(),
    getActiveSubjects: vi.fn().mockResolvedValue([]),
    getNodeLabels: vi.fn().mockResolvedValue(new Map()),
    getAncestorMap: vi.fn().mockResolvedValue(new Map()),
    publishVersion: vi.fn(),
    ...overrides,
  } as CatalogService;
}

function makeRepo(): CustomSubjectRepository & { inserted: unknown[] } {
  const inserted: unknown[] = [];
  return {
    inserted,
    list: vi.fn().mockResolvedValue([]),
    insert: vi.fn().mockImplementation(async (row) => {
      inserted.push(row);
      return { ...row, createdAt: new Date() } satisfies CustomSubjectRow;
    }),
    delete: vi.fn().mockResolvedValue(undefined),
  } as unknown as CustomSubjectRepository & { inserted: unknown[] };
}

describe('CustomSubjectService.create', () => {
  const validInput = { name: 'Meu tema', parentId: 'area-1', weight: 3, incidence: 1.5 };

  it('inserts a valid subject and stamps the current catalog version', async () => {
    const repo = makeRepo();
    const service = createCustomSubjectService({ repository: repo, catalog: makeCatalog() });

    const result = await service.create('user-1', validInput);

    expect(result.name).toBe('Meu tema');
    expect(result.parentId).toBe('area-1');
    expect(result.weight).toBe(3);
    expect(result.incidence).toBe(1.5);
    expect(result.catalogVersion).toBe(1);
    expect(result.id.startsWith('custom:')).toBe(true);
  });

  it('rejects an empty name', async () => {
    const service = createCustomSubjectService({
      repository: makeRepo(),
      catalog: makeCatalog(),
    });
    await expect(service.create('u', { ...validInput, name: '   ' })).rejects.toBeInstanceOf(
      CustomSubjectValidationError,
    );
  });

  it('rejects a weight out of range', async () => {
    const service = createCustomSubjectService({
      repository: makeRepo(),
      catalog: makeCatalog(),
    });
    await expect(service.create('u', { ...validInput, weight: 6 })).rejects.toBeInstanceOf(
      CustomSubjectValidationError,
    );
  });

  it('rejects a negative incidence', async () => {
    const service = createCustomSubjectService({
      repository: makeRepo(),
      catalog: makeCatalog(),
    });
    await expect(service.create('u', { ...validInput, incidence: -0.1 })).rejects.toBeInstanceOf(
      CustomSubjectValidationError,
    );
  });

  it('rejects an incidence above the 5 cap', async () => {
    const service = createCustomSubjectService({
      repository: makeRepo(),
      catalog: makeCatalog(),
    });
    await expect(service.create('u', { ...validInput, incidence: 5.1 })).rejects.toBeInstanceOf(
      CustomSubjectValidationError,
    );
  });

  it('rejects a parentId that is not an intermediate node', async () => {
    const service = createCustomSubjectService({
      repository: makeRepo(),
      catalog: makeCatalog({
        getIntermediateIds: vi.fn().mockResolvedValue(new Set(['area-other'])),
      }),
    });
    await expect(service.create('u', validInput)).rejects.toBeInstanceOf(
      CustomSubjectValidationError,
    );
  });

  it('rejects when no catalog is published', async () => {
    const service = createCustomSubjectService({
      repository: makeRepo(),
      catalog: makeCatalog({ getCurrentVersion: vi.fn().mockResolvedValue(null) }),
    });
    await expect(service.create('u', validInput)).rejects.toBeInstanceOf(
      CustomSubjectValidationError,
    );
  });
});
