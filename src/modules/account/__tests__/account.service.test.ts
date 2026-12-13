import { describe, expect, it } from 'vitest';

import type { AccountRepository, PreferencesRow, ResolvedPreferences } from '../account.repository';
import { createAccountService, DEFAULT_TIMEZONE } from '../account.service';

function makeRepository(timezone: string): AccountRepository {
  let stored: PreferencesRow | null = null;
  let currentTimezone = timezone;
  return {
    async getUser(userId) {
      return { id: userId, email: 'qa@test.com', timezone: currentTimezone };
    },
    async ensureUser() {},
    async setTimezone(_userId, value) {
      currentTimezone = value;
    },
    async getPreferences() {
      return stored;
    },
    async upsertPreferences(userId, input: ResolvedPreferences) {
      stored = { userId, ...input };
    },
  };
}

describe('account service effective preferences', () => {
  it('uses the stored timezone when it is valid', async () => {
    const service = createAccountService(makeRepository('Europe/Lisbon'));
    const effective = await service.getEffectivePreferences('user-1');
    expect(effective.timezone).toBe('Europe/Lisbon');
  });

  it('falls back to the default timezone when the stored one is invalid', async () => {
    const service = createAccountService(makeRepository('Mars/Olympus'));
    const effective = await service.getEffectivePreferences('user-1');
    expect(effective.timezone).toBe(DEFAULT_TIMEZONE);
  });
});
