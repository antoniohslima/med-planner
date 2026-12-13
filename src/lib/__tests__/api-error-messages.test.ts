import { describe, expect, it } from 'vitest';

import { describeApiError } from '../api-error-messages';

describe('describeApiError', () => {
  it('translates known API error codes', () => {
    expect(describeApiError(new Error('already_in_plan'), 'fallback')).toBe(
      'Esse assunto já está no plano de hoje.',
    );
  });

  it('uses the fallback for internal or unknown codes', () => {
    expect(describeApiError(new Error('internal_error'), 'Tente de novo.')).toBe('Tente de novo.');
    expect(describeApiError(new Error('something_new'), 'Tente de novo.')).toBe('Tente de novo.');
    expect(describeApiError('not an error', 'Tente de novo.')).toBe('Tente de novo.');
  });

  it('explains network failures', () => {
    expect(describeApiError(new TypeError('Failed to fetch'), 'x')).toBe(
      'Sem conexão com o servidor. Verifique sua internet e tente novamente.',
    );
  });
});
