import { and, eq, gt, isNull } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import { passwordResetToken, session, user } from '@/db/schema';

export interface AuthUserRow {
  id: string;
  email: string;
  passwordHash: string;
}

export interface AuthSessionRow {
  userId: string;
  email: string;
  expiresAt: Date;
  lastUsedAt: Date | null;
}

export interface AuthRepository {
  findUserByEmail(email: string): Promise<AuthUserRow | null>;
  createUser(email: string, passwordHash: string): Promise<{ id: string; email: string }>;
  createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  findSession(tokenHash: string): Promise<AuthSessionRow | null>;
  touchSession(tokenHash: string, usedAt: Date): Promise<void>;
  deleteSession(tokenHash: string): Promise<void>;
  deleteUserSessions(userId: string): Promise<void>;
  updateUserPassword(userId: string, passwordHash: string): Promise<void>;
  createPasswordResetToken(
    userId: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void>;
  consumePasswordResetToken(tokenHash: string, usedAt: Date): Promise<string | null>;
  invalidateUserPasswordResetTokens(userId: string, usedAt: Date): Promise<void>;
}

export function createAuthRepository(exec: Executor): AuthRepository {
  return {
    async findUserByEmail(email) {
      const rows = await exec
        .select({ id: user.id, email: user.email, passwordHash: user.passwordHash })
        .from(user)
        .where(eq(user.email, email))
        .limit(1);
      return rows[0] ?? null;
    },

    async createUser(email, passwordHash) {
      const rows = await exec
        .insert(user)
        .values({ email, passwordHash })
        .returning({ id: user.id, email: user.email });
      return rows[0];
    },

    async createSession(userId, tokenHash, expiresAt) {
      await exec.insert(session).values({ userId, tokenHash, expiresAt });
    },

    async findSession(tokenHash) {
      const rows = await exec
        .select({
          userId: session.userId,
          email: user.email,
          expiresAt: session.expiresAt,
          lastUsedAt: session.lastUsedAt,
        })
        .from(session)
        .innerJoin(user, eq(session.userId, user.id))
        .where(eq(session.tokenHash, tokenHash))
        .limit(1);
      return rows[0] ?? null;
    },

    async touchSession(tokenHash, usedAt) {
      await exec.update(session).set({ lastUsedAt: usedAt }).where(eq(session.tokenHash, tokenHash));
    },

    async deleteSession(tokenHash) {
      await exec.delete(session).where(eq(session.tokenHash, tokenHash));
    },

    async deleteUserSessions(userId) {
      await exec.delete(session).where(eq(session.userId, userId));
    },

    async updateUserPassword(userId, passwordHash) {
      await exec.update(user).set({ passwordHash }).where(eq(user.id, userId));
    },

    async createPasswordResetToken(userId, tokenHash, expiresAt) {
      await exec.insert(passwordResetToken).values({ userId, tokenHash, expiresAt });
    },

    async consumePasswordResetToken(tokenHash, usedAt) {
      const rows = await exec
        .update(passwordResetToken)
        .set({ usedAt })
        .where(
          and(
            eq(passwordResetToken.tokenHash, tokenHash),
            isNull(passwordResetToken.usedAt),
            gt(passwordResetToken.expiresAt, usedAt),
          ),
        )
        .returning({ userId: passwordResetToken.userId });
      return rows[0]?.userId ?? null;
    },

    async invalidateUserPasswordResetTokens(userId, usedAt) {
      await exec
        .update(passwordResetToken)
        .set({ usedAt })
        .where(and(eq(passwordResetToken.userId, userId), isNull(passwordResetToken.usedAt)));
    },
  };
}
