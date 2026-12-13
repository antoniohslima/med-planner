import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import type { AuthRepository } from '../auth.repository';
import { EmailTakenError, createAuthService } from '../auth.service';

function makeFakeRepo() {
  const users = new Map<string, { id: string; email: string; passwordHash: string }>();
  const sessions = new Map<string, { userId: string; expiresAt: Date; lastUsedAt: Date | null }>();
  const resetTokens = new Map<
    string,
    { userId: string; expiresAt: Date; usedAt: Date | null }
  >();

  const repo: AuthRepository = {
    async findUserByEmail(email) {
      return users.get(email) ?? null;
    },
    async createUser(email, passwordHash) {
      if (users.has(email)) {
        const err = new Error('duplicate') as Error & { code?: string };
        err.code = '23505';
        throw err;
      }
      const row = { id: randomUUID(), email, passwordHash };
      users.set(email, row);
      return { id: row.id, email: row.email };
    },
    async createSession(userId, tokenHash, expiresAt) {
      sessions.set(tokenHash, { userId, expiresAt, lastUsedAt: null });
    },
    async findSession(tokenHash) {
      const s = sessions.get(tokenHash);
      if (!s) return null;
      const u = [...users.values()].find((x) => x.id === s.userId);
      return u
        ? { userId: s.userId, email: u.email, expiresAt: s.expiresAt, lastUsedAt: s.lastUsedAt }
        : null;
    },
    async touchSession(tokenHash, usedAt) {
      const s = sessions.get(tokenHash);
      if (s) s.lastUsedAt = usedAt;
    },
    async deleteSession(tokenHash) {
      sessions.delete(tokenHash);
    },
    async deleteUserSessions(userId) {
      for (const [tokenHash, s] of sessions) {
        if (s.userId === userId) sessions.delete(tokenHash);
      }
    },
    async updateUserPassword(userId, passwordHash) {
      const u = [...users.values()].find((x) => x.id === userId);
      if (u) u.passwordHash = passwordHash;
    },
    async createPasswordResetToken(userId, tokenHash, expiresAt) {
      resetTokens.set(tokenHash, { userId, expiresAt, usedAt: null });
    },
    async consumePasswordResetToken(tokenHash, usedAt) {
      const t = resetTokens.get(tokenHash);
      if (!t || t.usedAt || t.expiresAt.getTime() <= usedAt.getTime()) return null;
      t.usedAt = usedAt;
      return t.userId;
    },
    async invalidateUserPasswordResetTokens(userId, usedAt) {
      for (const t of resetTokens.values()) {
        if (t.userId === userId && !t.usedAt) t.usedAt = usedAt;
      }
    },
  };
  return { repo, users, sessions, resetTokens };
}

describe('AuthService', () => {
  const creds = { email: 'Aluno@Example.com', password: 'sup3rsecret' };

  it('registers a user and issues a session that authenticates', async () => {
    const { repo } = makeFakeRepo();
    const service = createAuthService(repo);

    const { user, token } = await service.register(creds);
    expect(user.email).toBe('aluno@example.com'); // normalized
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);

    expect(await service.authenticate(token)).toEqual({ userId: user.id, email: 'aluno@example.com' });
  });

  it('rejects a duplicate email', async () => {
    const { repo } = makeFakeRepo();
    const service = createAuthService(repo);
    await service.register(creds);
    await expect(service.register(creds)).rejects.toBeInstanceOf(EmailTakenError);
  });

  it('logs in with correct credentials and rejects wrong ones', async () => {
    const { repo } = makeFakeRepo();
    const service = createAuthService(repo);
    await service.register(creds);

    expect(await service.login({ email: 'aluno@example.com', password: 'wrong' })).toBeNull();
    expect(await service.login({ email: 'nobody@example.com', password: 'sup3rsecret' })).toBeNull();

    const ok = await service.login({ email: 'ALUNO@example.com', password: 'sup3rsecret' });
    expect(ok).not.toBeNull();
    expect(await service.authenticate(ok!.token)).not.toBeNull();
  });

  it('stops authenticating after logout', async () => {
    const { repo } = makeFakeRepo();
    const service = createAuthService(repo);
    const { token } = await service.register(creds);
    await service.logout(token);
    expect(await service.authenticate(token)).toBeNull();
  });

  it('stops authenticating once the session has expired', async () => {
    const { repo } = makeFakeRepo();
    let now = new Date('2026-01-01T00:00:00Z');
    const service = createAuthService(repo, () => now);
    const { token } = await service.register(creds);

    expect(await service.authenticate(token)).not.toBeNull();
    now = new Date('2026-03-01T00:00:00Z'); // > 30 days later
    expect(await service.authenticate(token)).toBeNull();
  });

  it('returns null for a garbage token', async () => {
    const { repo } = makeFakeRepo();
    const service = createAuthService(repo);
    expect(await service.authenticate('not-a-real-token')).toBeNull();
  });

  it('resets the password with a valid token and kills existing sessions', async () => {
    const { repo } = makeFakeRepo();
    const service = createAuthService(repo);
    const { token: sessionToken } = await service.register(creds);

    const reset = await service.requestPasswordReset('aluno@example.com');
    expect(reset?.email).toBe('aluno@example.com');
    expect(await service.resetPassword(reset!.token, 'nova-senha-123')).toBe(true);

    expect(await service.authenticate(sessionToken)).toBeNull();
    expect(
      await service.login({ email: 'aluno@example.com', password: 'sup3rsecret' }),
    ).toBeNull();
    expect(
      await service.login({ email: 'aluno@example.com', password: 'nova-senha-123' }),
    ).not.toBeNull();
    expect(await service.resetPassword(reset!.token, 'outra-senha-123')).toBe(false);
  });

  it('does not issue a reset token for an unknown email', async () => {
    const { repo } = makeFakeRepo();
    const service = createAuthService(repo);
    expect(await service.requestPasswordReset('nobody@example.com')).toBeNull();
  });

  it('rejects an expired reset token', async () => {
    const { repo } = makeFakeRepo();
    let now = new Date('2026-01-01T00:00:00Z');
    const service = createAuthService(repo, () => now);
    await service.register(creds);
    const reset = await service.requestPasswordReset('aluno@example.com');

    now = new Date('2026-01-01T02:00:00Z');
    expect(await service.resetPassword(reset!.token, 'nova-senha-123')).toBe(false);
  });

  it('records when a session was last used, at most once per interval', async () => {
    let clock = new Date('2026-12-13T12:00:00Z');
    const { repo, sessions } = makeFakeRepo();
    const service = createAuthService(repo, () => clock);
    const { token } = await service.register(creds);
    const stored = () => [...sessions.values()][0];

    await service.authenticate(token);
    expect(stored().lastUsedAt?.toISOString()).toBe('2026-12-13T12:00:00.000Z');

    clock = new Date('2026-12-13T12:05:00Z');
    await service.authenticate(token);
    expect(stored().lastUsedAt?.toISOString()).toBe('2026-12-13T12:00:00.000Z');

    clock = new Date('2026-12-13T12:20:00Z');
    await service.authenticate(token);
    expect(stored().lastUsedAt?.toISOString()).toBe('2026-12-13T12:20:00.000Z');
  });
});
