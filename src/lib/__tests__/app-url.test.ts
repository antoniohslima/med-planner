import { describe, expect, it } from 'vitest';

import { AppUrlNotConfiguredError, resolveAppOrigin } from '../app-url';

const REQUEST_ORIGIN = 'https://attacker.example';

describe('resolveAppOrigin', () => {
  it('uses APP_URL and ignores the request origin', () => {
    const env = { NODE_ENV: 'production', APP_URL: 'https://pulso.example/some/path' } as NodeJS.ProcessEnv;
    expect(resolveAppOrigin(REQUEST_ORIGIN, env)).toBe('https://pulso.example');
  });

  it('falls back to the Vercel production domain, which has no scheme', () => {
    const env = { NODE_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: 'pulso.vercel.app' } as NodeJS.ProcessEnv;
    expect(resolveAppOrigin(REQUEST_ORIGIN, env)).toBe('https://pulso.vercel.app');
  });

  it('refuses to use the request origin in production', () => {
    const env = { NODE_ENV: 'production' } as NodeJS.ProcessEnv;
    expect(() => resolveAppOrigin(REQUEST_ORIGIN, env)).toThrow(AppUrlNotConfiguredError);
  });

  it('accepts the request origin in development', () => {
    const env = { NODE_ENV: 'development' } as NodeJS.ProcessEnv;
    expect(resolveAppOrigin('http://localhost:3000', env)).toBe('http://localhost:3000');
  });

  it('reports a malformed APP_URL as a configuration error', () => {
    const env = { NODE_ENV: 'production', APP_URL: 'https://exa mple.com:99999' } as NodeJS.ProcessEnv;
    expect(() => resolveAppOrigin(REQUEST_ORIGIN, env)).toThrow(AppUrlNotConfiguredError);
  });
});
