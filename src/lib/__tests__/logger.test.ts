import { describe, expect, it } from 'vitest';

import {
  emailDomain,
  getRequestContext,
  runWithRequestContext,
  serializeError,
  setRequestUser,
} from '../logger';
import { resolveRequestId } from '../request-logging';

describe('serializeError', () => {
  it('keeps diagnostic fields and drops query parameters', () => {
    const error = Object.assign(new Error('duplicate key'), {
      code: '23505',
      constraint_name: 'user_email_unique',
      query: 'insert into "user" ("email", "password_hash") values ($1, $2)',
      parameters: ['qa@test.com', 'scrypt$secret$hash'],
    });

    const serialized = serializeError(error);

    expect(serialized).toMatchObject({
      type: 'Error',
      message: 'duplicate key',
      code: '23505',
      constraint_name: 'user_email_unique',
    });
    expect(JSON.stringify(serialized)).not.toContain('scrypt$secret$hash');
    expect(serialized).not.toHaveProperty('parameters');
    expect(serialized).not.toHaveProperty('query');
  });

  it('handles non-error values', () => {
    expect(serializeError('boom')).toEqual({ type: 'string', message: 'boom' });
  });
});

describe('request context', () => {
  it('carries the request id and the authenticated user through async calls', async () => {
    await runWithRequestContext({ requestId: 'req-12345678' }, async () => {
      await Promise.resolve();
      setRequestUser('user-1');
      expect(getRequestContext()).toEqual({ requestId: 'req-12345678', userId: 'user-1' });
    });
    expect(getRequestContext()).toBeUndefined();
  });
});

describe('resolveRequestId', () => {
  const request = (headers: Record<string, string>) => ({ headers: new Headers(headers) });

  it('reuses a well-formed incoming request id', () => {
    expect(resolveRequestId(request({ 'x-request-id': 'abc-12345678' }))).toBe('abc-12345678');
  });

  it('generates a new id when the incoming one is unsafe', () => {
    const id = resolveRequestId(request({ 'x-request-id': 'bad id; with spaces' }));
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('emailDomain', () => {
  it('returns only the domain part', () => {
    expect(emailDomain('Aluno@Example.COM')).toBe('example.com');
    expect(emailDomain('nope')).toBeNull();
  });
});
