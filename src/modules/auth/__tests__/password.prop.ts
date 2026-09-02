import { expect } from 'vitest';
import { test, fc } from '@fast-check/vitest';

import { hashPassword, verifyPassword } from '../password';

const password = fc.string({ minLength: 1, maxLength: 64 });

test.prop([password], { numRuns: 25, timeout: 30000 })('verifies a matching password', async (pw) => {
  const stored = await hashPassword(pw);
  expect(stored.startsWith('scrypt$')).toBe(true);
  expect(await verifyPassword(pw, stored)).toBe(true);
});

test.prop([password, password], { numRuns: 25, timeout: 30000 })(
  'rejects a non-matching password',
  async (a, b) => {
    fc.pre(a !== b);
    expect(await verifyPassword(b, await hashPassword(a))).toBe(false);
  },
);

test.prop([password], { numRuns: 10, timeout: 30000 })('produces a fresh salt each call', async (pw) => {
  expect(await hashPassword(pw)).not.toBe(await hashPassword(pw));
});

test('returns false for malformed stored values', async () => {
  for (const bad of ['', 'nope', 'scrypt$only-two', 'bcrypt$aaa$bbb', 'scrypt$@@@$@@@']) {
    expect(await verifyPassword('whatever', bad)).toBe(false);
  }
});
