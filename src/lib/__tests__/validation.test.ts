import { describe, expect, it } from 'vitest';

import { timezoneSchema } from '../validation';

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
