import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import type { AuthRepository } from '../auth.repository';
import { EmailTakenError, createAuthService } from '../auth.service';

function makeFakeRepo() {
  const users = new Map<string, { id: string; email: string; passwordHash: string }>();
  const sessions = new Map<string, { userId: string; expiresAt: Date }>();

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
      sessions.set(tokenHash, { userId, expiresAt });
    },
    async findSession(tokenHash) {
      const s = sessions.get(tokenHash);
      if (!s) return null;
      const u = [...users.values()].find((x) => x.id === s.userId);
      return u ? { userId: s.userId, email: u.email, expiresAt: s.expiresAt } : null;
    },
    async deleteSession(tokenHash) {
      sessions.delete(tokenHash);
    },
  };
  return { repo, users, sessions };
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
});
