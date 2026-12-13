import { createHash, randomBytes } from 'node:crypto';

import type { AuthRepository } from './auth.repository';
import { hashPassword, verifyPassword } from './password';

/** Thrown by `register` when the email already has an account. */
export class EmailTakenError extends Error {
  constructor() {
    super('email_taken');
    this.name = 'EmailTakenError';
  }
}

export interface AuthResult {
  user: { id: string; email: string };
  token: string;
}

export interface AuthService {
  register(input: { email: string; password: string }): Promise<AuthResult>;
  login(input: { email: string; password: string }): Promise<AuthResult | null>;
  authenticate(token: string): Promise<{ userId: string; email: string } | null>;
  logout(token: string): Promise<void>;
  requestPasswordReset(email: string): Promise<{ email: string; token: string } | null>;
  resetPassword(token: string, password: string): Promise<boolean>;
}

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
const SESSION_TOUCH_INTERVAL_MS = 15 * 60 * 1000;

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === '23505';
}

export function createAuthService(
  repository: AuthRepository,
  now: () => Date = () => new Date(),
): AuthService {
  async function mintSession(userId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now().getTime() + SESSION_TTL_MS);
    await repository.createSession(userId, hashSessionToken(token), expiresAt);
    return token;
  }

  return {
    async register({ email, password }) {
      const normalizedEmail = email.trim().toLowerCase();
      if (await repository.findUserByEmail(normalizedEmail)) {
        throw new EmailTakenError();
      }
      const passwordHash = await hashPassword(password);
      let created: { id: string; email: string };
      try {
        created = await repository.createUser(normalizedEmail, passwordHash);
      } catch (error) {
        if (isUniqueViolation(error)) throw new EmailTakenError();
        throw error;
      }
      const token = await mintSession(created.id);
      return { user: created, token };
    },

    async login({ email, password }) {
      const normalizedEmail = email.trim().toLowerCase();
      const found = await repository.findUserByEmail(normalizedEmail);
      if (!found) return null;
      if (!(await verifyPassword(password, found.passwordHash))) return null;
      const token = await mintSession(found.id);
      return { user: { id: found.id, email: found.email }, token };
    },

    async authenticate(token) {
      const tokenHash = hashSessionToken(token);
      const found = await repository.findSession(tokenHash);
      if (!found) return null;
      if (found.expiresAt.getTime() <= now().getTime()) {
        await repository.deleteSession(tokenHash);
        return null;
      }
      const current = now();
      if (
        !found.lastUsedAt ||
        current.getTime() - found.lastUsedAt.getTime() >= SESSION_TOUCH_INTERVAL_MS
      ) {
        await repository.touchSession(tokenHash, current);
      }
      return { userId: found.userId, email: found.email };
    },

    async logout(token) {
      await repository.deleteSession(hashSessionToken(token));
    },

    async requestPasswordReset(email) {
      const normalizedEmail = email.trim().toLowerCase();
      const found = await repository.findUserByEmail(normalizedEmail);
      if (!found) return null;
      const token = randomBytes(32).toString('base64url');
      const expiresAt = new Date(now().getTime() + PASSWORD_RESET_TTL_MS);
      await repository.createPasswordResetToken(found.id, hashSessionToken(token), expiresAt);
      return { email: found.email, token };
    },

    async resetPassword(token, password) {
      const usedAt = now();
      const userId = await repository.consumePasswordResetToken(hashSessionToken(token), usedAt);
      if (!userId) return false;
      const passwordHash = await hashPassword(password);
      await repository.updateUserPassword(userId, passwordHash);
      await repository.invalidateUserPasswordResetTokens(userId, usedAt);
      await repository.deleteUserSessions(userId);
      return true;
    },
  };
}
