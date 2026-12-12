import { and, count, desc, eq, gt, gte, inArray, ne } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import {
  abuseReport,
  dayLedger,
  question,
  questionAttempt,
  questionHighlight,
  questionNote,
  questionSession,
  reviewLog,
  session,
  streakState,
  subjectProgress,
} from '@/db/schema';

export type AbuseReportCategory =
  | 'conta_compartilhada'
  | 'rateio'
  | 'conteudo_fora'
  | 'outro';

export interface ActiveSessionRow {
  createdAt: Date;
  lastUsedAt: Date | null;
  expiresAt: Date;
  current: boolean;
}

export interface ResetCounts {
  attempts: number;
  subjectProgress: number;
  reviewLogs: number;
  sessions: number;
  notes: number;
  highlights: number;
}

export interface SettingsRepository {
  listActiveSessions(userId: string, currentTokenHash: string | null, now: Date): Promise<ActiveSessionRow[]>;
  revokeOtherSessions(userId: string, currentTokenHash: string): Promise<number>;
  createAbuseReport(input: {
    reporterUserId: string;
    category: AbuseReportCategory;
    description: string;
    evidenceUrl: string | null;
  }): Promise<{ id: string }>;
  countAbuseReportsSince(userId: string, since: Date): Promise<number>;
  resetAllProgress(userId: string, includeNotes: boolean): Promise<ResetCounts>;
  resetAreaProgress(
    userId: string,
    subjectIds: string[],
    includeNotes: boolean,
  ): Promise<ResetCounts>;
}

function deletedCount(rows: unknown[]): number {
  return rows.length;
}

export function createSettingsRepository(exec: Executor): SettingsRepository {
  async function deleteNotesAndHighlights(
    userId: string,
    subjectIds: string[] | null,
  ): Promise<{ notes: number; highlights: number }> {
    if (subjectIds !== null && subjectIds.length === 0) return { notes: 0, highlights: 0 };
    const noteScope =
      subjectIds === null
        ? eq(questionNote.userId, userId)
        : and(
            eq(questionNote.userId, userId),
            inArray(
              questionNote.questionId,
              exec
                .select({ id: question.id })
                .from(question)
                .where(inArray(question.subjectId, subjectIds)),
            ),
          );
    const highlightScope =
      subjectIds === null
        ? eq(questionHighlight.userId, userId)
        : and(
            eq(questionHighlight.userId, userId),
            inArray(
              questionHighlight.questionId,
              exec
                .select({ id: question.id })
                .from(question)
                .where(inArray(question.subjectId, subjectIds)),
            ),
          );
    const notes = await exec
      .delete(questionNote)
      .where(noteScope)
      .returning({ id: questionNote.id });
    const highlights = await exec
      .delete(questionHighlight)
      .where(highlightScope)
      .returning({ id: questionHighlight.id });
    return { notes: deletedCount(notes), highlights: deletedCount(highlights) };
  }

  return {
    async listActiveSessions(userId, currentTokenHash, now) {
      const rows = await exec
        .select({
          tokenHash: session.tokenHash,
          createdAt: session.createdAt,
          lastUsedAt: session.lastUsedAt,
          expiresAt: session.expiresAt,
        })
        .from(session)
        .where(and(eq(session.userId, userId), gt(session.expiresAt, now)))
        .orderBy(desc(session.createdAt));
      return rows.map((row) => ({
        createdAt: row.createdAt,
        lastUsedAt: row.lastUsedAt,
        expiresAt: row.expiresAt,
        current: currentTokenHash !== null && row.tokenHash === currentTokenHash,
      }));
    },

    async revokeOtherSessions(userId, currentTokenHash) {
      const rows = await exec
        .delete(session)
        .where(and(eq(session.userId, userId), ne(session.tokenHash, currentTokenHash)))
        .returning({ id: session.id });
      return deletedCount(rows);
    },

    async createAbuseReport(input) {
      const rows = await exec
        .insert(abuseReport)
        .values(input)
        .returning({ id: abuseReport.id });
      return { id: rows[0].id };
    },

    async countAbuseReportsSince(userId, since) {
      const rows = await exec
        .select({ total: count() })
        .from(abuseReport)
        .where(and(eq(abuseReport.reporterUserId, userId), gte(abuseReport.createdAt, since)));
      return rows[0]?.total ?? 0;
    },

    async resetAllProgress(userId, includeNotes) {
      const notes = includeNotes
        ? await deleteNotesAndHighlights(userId, null)
        : { notes: 0, highlights: 0 };
      const attempts = await exec
        .delete(questionAttempt)
        .where(eq(questionAttempt.userId, userId))
        .returning({ id: questionAttempt.id });
      const sessions = await exec
        .delete(questionSession)
        .where(eq(questionSession.userId, userId))
        .returning({ id: questionSession.id });
      const progress = await exec
        .delete(subjectProgress)
        .where(eq(subjectProgress.userId, userId))
        .returning({ subjectId: subjectProgress.subjectId });
      const logs = await exec
        .delete(reviewLog)
        .where(eq(reviewLog.userId, userId))
        .returning({ id: reviewLog.id });
      await exec.delete(dayLedger).where(eq(dayLedger.userId, userId));
      await exec.delete(streakState).where(eq(streakState.userId, userId));
      return {
        attempts: deletedCount(attempts),
        subjectProgress: deletedCount(progress),
        reviewLogs: deletedCount(logs),
        sessions: deletedCount(sessions),
        notes: notes.notes,
        highlights: notes.highlights,
      };
    },

    async resetAreaProgress(userId, subjectIds, includeNotes) {
      if (subjectIds.length === 0) {
        return {
          attempts: 0,
          subjectProgress: 0,
          reviewLogs: 0,
          sessions: 0,
          notes: 0,
          highlights: 0,
        };
      }
      const notes = includeNotes
        ? await deleteNotesAndHighlights(userId, subjectIds)
        : { notes: 0, highlights: 0 };
      const attempts = await exec
        .delete(questionAttempt)
        .where(
          and(
            eq(questionAttempt.userId, userId),
            inArray(questionAttempt.subjectId, subjectIds),
          ),
        )
        .returning({ id: questionAttempt.id });
      const progress = await exec
        .delete(subjectProgress)
        .where(
          and(
            eq(subjectProgress.userId, userId),
            inArray(subjectProgress.subjectId, subjectIds),
          ),
        )
        .returning({ subjectId: subjectProgress.subjectId });
      const logs = await exec
        .delete(reviewLog)
        .where(
          and(eq(reviewLog.userId, userId), inArray(reviewLog.subjectId, subjectIds)),
        )
        .returning({ id: reviewLog.id });
      return {
        attempts: deletedCount(attempts),
        subjectProgress: deletedCount(progress),
        reviewLogs: deletedCount(logs),
        sessions: 0,
        notes: notes.notes,
        highlights: notes.highlights,
      };
    },
  };
}
