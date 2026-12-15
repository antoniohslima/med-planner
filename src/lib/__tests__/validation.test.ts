import { describe, expect, it } from 'vitest';

import { INSTITUTIONS } from '../institutions';
import { emailSchema, institutionSchema, isUuid, timezoneSchema } from '../validation';

describe('timezoneSchema', () => {
  it('accepts IANA timezones', () => {
    expect(timezoneSchema.safeParse('America/Sao_Paulo').success).toBe(true);
    expect(timezoneSchema.safeParse('UTC').success).toBe(true);
  });

  it('rejects unknown timezones', () => {
    expect(timezoneSchema.safeParse('Mars/Olympus').success).toBe(false);
    expect(timezoneSchema.safeParse('').success).toBe(false);
  });
});

describe('isUuid', () => {
  it('recognises uuids and rejects anything else', () => {
    expect(isUuid('f0bf59fc-6535-44a8-a2b5-b73f935d20ea')).toBe(true);
    expect(isUuid('not-a-uuid')).toBe(false);
    expect(isUuid('')).toBe(false);
  });
});

describe('emailSchema', () => {
  it('trims surrounding whitespace before validating', () => {
    expect(emailSchema.parse('  qa@test.com ')).toBe('qa@test.com');
  });

  it('rejects malformed emails', () => {
    expect(emailSchema.safeParse('nope').success).toBe(false);
  });
});

describe('institutionSchema', () => {
  it('accepts every institution the goal page offers', () => {
    const rejected = INSTITUTIONS.filter((entry) => !institutionSchema.safeParse(entry).success);
    expect(rejected).toEqual([]);
  });
});
