import type { CatalogService } from '@/modules/catalog/catalog.service';

import type {
  AbuseReportCategory,
  ActiveSessionRow,
  ResetCounts,
  SettingsRepository,
} from './settings.repository';

export type { AbuseReportCategory, ActiveSessionRow, ResetCounts };

export const RESET_CONFIRM_TEXT = 'RECOMEÇAR';

const ABUSE_REPORT_DAILY_LIMIT = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

export class SettingsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SettingsValidationError';
  }
}

export class SettingsRateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SettingsRateLimitError';
  }
}

export interface SettingsService {
  listActiveSessions(
    userId: string,
    currentTokenHash: string | null,
  ): Promise<ActiveSessionRow[]>;
  revokeOtherSessions(userId: string, currentTokenHash: string): Promise<number>;
  reportAbuse(
    userId: string,
    input: { category: AbuseReportCategory; description: string; evidenceUrl?: string | null },
  ): Promise<{ id: string }>;
  resetProgress(
    userId: string,
    input: {
      scope: 'all' | 'area';
      areaId?: string | null;
      includeNotes: boolean;
      confirmText: string;
    },
  ): Promise<ResetCounts>;
}

export function createSettingsService(deps: {
  repository: SettingsRepository;
  catalog: CatalogService;
  now?: () => Date;
}): SettingsService {
  const now = deps.now ?? (() => new Date());
  return {
    listActiveSessions(userId, currentTokenHash) {
      return deps.repository.listActiveSessions(userId, currentTokenHash, now());
    },

    revokeOtherSessions(userId, currentTokenHash) {
      return deps.repository.revokeOtherSessions(userId, currentTokenHash);
    },

    async reportAbuse(userId, input) {
      const description = input.description.trim();
      if (description.length < 10) {
        throw new SettingsValidationError('description_too_short');
      }
      const evidenceUrl = input.evidenceUrl?.trim() ? input.evidenceUrl.trim() : null;
      if (evidenceUrl !== null && !/^https?:\/\//i.test(evidenceUrl)) {
        throw new SettingsValidationError('evidence_url_invalid');
      }
      const recentReports = await deps.repository.countAbuseReportsSince(
        userId,
        new Date(now().getTime() - DAY_MS),
      );
      if (recentReports >= ABUSE_REPORT_DAILY_LIMIT) {
        throw new SettingsRateLimitError('abuse_report_rate_limited');
      }
      return deps.repository.createAbuseReport({
        reporterUserId: userId,
        category: input.category,
        description: description.slice(0, 4000),
        evidenceUrl,
      });
    },

    async resetProgress(userId, input) {
      if (input.confirmText.trim().toUpperCase() !== RESET_CONFIRM_TEXT) {
        throw new SettingsValidationError('confirm_text_mismatch');
      }
      if (input.scope === 'all') {
        return deps.repository.resetAllProgress(userId, input.includeNotes);
      }
      const areaId = input.areaId?.trim();
      if (!areaId) {
        throw new SettingsValidationError('area_required');
      }
      const version = await deps.catalog.getCurrentVersion();
      if (version === null) {
        throw new SettingsValidationError('catalog_unavailable');
      }
      const subjects = await deps.catalog.getActiveSubjects(version);
      const subjectIds = subjects
        .filter(
          (subject) =>
            subject.subjectId === areaId || subject.ancestorIds.includes(areaId),
        )
        .map((subject) => subject.subjectId);
      if (subjectIds.length === 0) {
        throw new SettingsValidationError('area_not_found');
      }
      return deps.repository.resetAreaProgress(userId, subjectIds, input.includeNotes);
    },
  };
}
