import { describe, expect, it, vi } from 'vitest';

import type { CatalogService } from '@/modules/catalog/catalog.service';

import type { SettingsRepository } from '../settings.repository';
import { createSettingsService, SettingsValidationError } from '../settings.service';

function fakeRepository(): SettingsRepository {
  return {
    listActiveSessions: vi.fn(async () => []),
    revokeOtherSessions: vi.fn(async () => 2),
    createAbuseReport: vi.fn(async () => ({ id: 'report-1' })),
    countAbuseReportsSince: vi.fn(async () => 0),
    resetAllProgress: vi.fn(async () => ({
      attempts: 10,
      subjectProgress: 3,
      reviewLogs: 4,
      sessions: 2,
      notes: 0,
      highlights: 0,
    })),
    resetAreaProgress: vi.fn(async () => ({
      attempts: 5,
      subjectProgress: 1,
      reviewLogs: 1,
      sessions: 0,
      notes: 1,
      highlights: 2,
    })),
  };
}

function fakeCatalog(): CatalogService {
  return {
    getCurrentVersion: vi.fn(async () => 1),
    getCatalogTree: vi.fn(async () => ({ version: 1, nodes: [] })),
    getActiveSubjects: vi.fn(async () => [
      {
        subjectId: 'meningite',
        name: 'Meningite',
        weight: 4,
        incidence: 4,
        level: 3,
        ancestorIds: ['infectologia', 'clinica-medica'],
      },
      {
        subjectId: 'asma',
        name: 'Asma',
        weight: 4,
        incidence: 4,
        level: 3,
        ancestorIds: ['pneumologia', 'clinica-medica'],
      },
      {
        subjectId: 'pre-natal',
        name: 'Pré-natal',
        weight: 4,
        incidence: 4,
        level: 3,
        ancestorIds: ['obstetricia', 'go'],
      },
    ]),
    getNodeLabels: vi.fn(async () => new Map()),
    getAncestorMap: vi.fn(async () => new Map()),
    getIntermediateIds: vi.fn(async () => new Set<string>()),
    publishVersion: vi.fn(async () => 2),
  };
}

describe('settings service', () => {
  it('rejects reset without the confirmation word', async () => {
    const repository = fakeRepository();
    const service = createSettingsService({ repository, catalog: fakeCatalog() });
    await expect(
      service.resetProgress('user-1', {
        scope: 'all',
        includeNotes: false,
        confirmText: 'apagar',
      }),
    ).rejects.toBeInstanceOf(SettingsValidationError);
    expect(repository.resetAllProgress).not.toHaveBeenCalled();
  });

  it('resets everything with the confirmation word, keeping notes by default choice', async () => {
    const repository = fakeRepository();
    const service = createSettingsService({ repository, catalog: fakeCatalog() });
    const counts = await service.resetProgress('user-1', {
      scope: 'all',
      includeNotes: false,
      confirmText: ' recomeçar ',
    });
    expect(repository.resetAllProgress).toHaveBeenCalledWith('user-1', false);
    expect(counts.attempts).toBe(10);
  });

  it('resets only subjects under the chosen area', async () => {
    const repository = fakeRepository();
    const service = createSettingsService({ repository, catalog: fakeCatalog() });
    await service.resetProgress('user-1', {
      scope: 'area',
      areaId: 'clinica-medica',
      includeNotes: true,
      confirmText: 'RECOMEÇAR',
    });
    expect(repository.resetAreaProgress).toHaveBeenCalledWith(
      'user-1',
      ['meningite', 'asma'],
      true,
    );
  });

  it('rejects an unknown area', async () => {
    const service = createSettingsService({
      repository: fakeRepository(),
      catalog: fakeCatalog(),
    });
    await expect(
      service.resetProgress('user-1', {
        scope: 'area',
        areaId: 'nao-existe',
        includeNotes: false,
        confirmText: 'RECOMEÇAR',
      }),
    ).rejects.toBeInstanceOf(SettingsValidationError);
  });

  it('validates abuse reports before recording', async () => {
    const repository = fakeRepository();
    const service = createSettingsService({ repository, catalog: fakeCatalog() });
    await expect(
      service.reportAbuse('user-1', { category: 'rateio', description: 'curta' }),
    ).rejects.toBeInstanceOf(SettingsValidationError);
    await expect(
      service.reportAbuse('user-1', {
        category: 'rateio',
        description: 'grupo dividindo uma assinatura só',
        evidenceUrl: 'sem-protocolo',
      }),
    ).rejects.toBeInstanceOf(SettingsValidationError);
    const report = await service.reportAbuse('user-1', {
      category: 'rateio',
      description: 'grupo dividindo uma assinatura só',
      evidenceUrl: 'https://example.com/post',
    });
    expect(report.id).toBe('report-1');
    expect(repository.createAbuseReport).toHaveBeenCalledWith({
      reporterUserId: 'user-1',
      category: 'rateio',
      description: 'grupo dividindo uma assinatura só',
      evidenceUrl: 'https://example.com/post',
    });
  });
});
