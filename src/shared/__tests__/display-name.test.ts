import { describe, expect, it } from 'vitest';

import {
  displayNameFromEmail,
  resolveDisplayName,
  storedDisplayName,
} from '../display-name';

describe('display name', () => {
  it('returns only the stored name for greetings, never an email derivation', () => {
    expect(storedDisplayName('Pedro Luna')).toBe('Pedro Luna');
    expect(storedDisplayName('  Pedro Luna  ')).toBe('Pedro Luna');
    expect(storedDisplayName(null)).toBeNull();
    expect(storedDisplayName(undefined)).toBeNull();
    expect(storedDisplayName('   ')).toBeNull();
  });

  it('falls back to the email only for public display', () => {
    expect(resolveDisplayName(null, 'pedro.luna@exemplo.com')).toBe('Pedro Luna');
    expect(resolveDisplayName('Pedro L.', 'pedro.luna@exemplo.com')).toBe('Pedro L.');
    expect(displayNameFromEmail('@exemplo.com')).toBe('Estudante');
  });
});
